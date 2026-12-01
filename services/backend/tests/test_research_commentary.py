"""Evidence integrity, explicit generation, budget and immutable cached results."""

import copy
import json

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import func, select
from test_fundamental import panel as financial_panel
from test_fundamental import store as financial_store

from stock_platform.api.main import app
from stock_platform.core.settings import settings
from stock_platform.modules.fundamental import commentary, jobs
from stock_platform.modules.fundamental.evidence import TOPICS, packet
from stock_platform.persistence.models import (
    ResearchAnalysis,
    ResearchCommentary,
    ResearchDailyBudget,
)

panel, store = financial_panel, financial_store


def valid_response():
    phrase = "Với bằng chứng {{f001}}, việc đánh giá cần xem tính nhất quán giữa kết quả kinh doanh và cơ sở định giá. Điều này gợi ý cần kiểm chứng các giả định thay vì suy ra lợi thế đầu tư từ một chỉ tiêu riêng lẻ. "
    text = phrase * 3
    return json.dumps(
        {
            "sections": [
                {"key": key, "paragraphs": [{"text": text, "evidence_ids": ["f001"]}]}
                for key, _ in TOPICS
            ]
        },
        ensure_ascii=False,
    )


@pytest.fixture
def prepared(panel, monkeypatch):
    rows = jobs.build("FPT")["results"]
    monkeypatch.setattr(commentary, "Session", panel)
    monkeypatch.setattr(settings, "llm_enabled", True)
    monkeypatch.setattr(settings, "llm_provider", "openai")
    monkeypatch.setattr(settings, "openai_api_key", SecretStr("test-secret"))
    monkeypatch.setattr(
        settings, "research_generation_token", SecretStr("server-secret")
    )
    return rows[0]["id"]


def test_evidence_is_stable_and_bank_metrics_are_appropriate(panel):
    identifier = jobs.build("VCB")["results"][0]["id"]
    with panel() as db:
        row = db.get(ResearchAnalysis, identifier)
        original = copy.deepcopy((row.payload, row.inputs))
        a, b = packet(row), packet(row)
        assert a == b
        labels = [fact["label"] for fact in a["facts"].values()]
        assert any("ROE" in label for label in labels)
        assert not any(
            "CFO/LNST" in label or "Vay nợ/VCSH" in label for label in labels
        )
        assert (row.payload, row.inputs) == original
        assert all(
            p["value"] is not None
            for c in a["charts"]
            for s in c["series"]
            for p in s["points"]
        )


def test_strict_output_resolves_only_evidence(prepared, panel):
    with panel() as db:
        evidence = packet(db.get(ResearchAnalysis, prepared))
    sections, count = commentary.validate_output(valid_response(), evidence)
    assert 900 <= count <= 1400
    assert "{{" not in sections[0]["paragraphs"][0]["text"]
    for invalid in [
        valid_response().replace("f001", "f999"),
        valid_response().replace("Với", "900 Với"),
        valid_response().replace("Với", "NẮM GIỮ Với"),
        '{"sections":[]}',
    ]:
        with pytest.raises(ValueError):
            commentary.validate_output(invalid, evidence)


def test_generation_is_once_and_does_not_change_analysis(prepared, panel, monkeypatch):
    calls = []

    def generate(evidence):
        with panel() as db:
            assert db.scalar(select(ResearchCommentary)).status == "attempted"
        calls.append(evidence)
        return valid_response(), {"input": 100, "output": 300}

    monkeypatch.setattr(commentary, "call_provider", generate)
    with panel() as db:
        original = db.get(ResearchAnalysis, prepared)
        old = copy.deepcopy(
            (original.payload, original.inputs, original.narrative, original.input_hash)
        )
    first = commentary.generate(prepared)
    second = commentary.generate(prepared)
    assert first == second and first["status"] == "ready"
    assert "_raw_output" not in first
    assert len(calls) == 1
    with panel() as db:
        assert db.scalar(select(func.count()).select_from(ResearchCommentary)) == 1
        assert db.scalar(select(ResearchDailyBudget)).used == 1
        original = db.get(ResearchAnalysis, prepared)
        assert (
            original.payload,
            original.inputs,
            original.narrative,
            original.input_hash,
        ) == old


@pytest.mark.parametrize("result", [None, '{"sections":[]}'])
def test_failure_keeps_rules_and_never_retries(prepared, panel, monkeypatch, result):
    calls = []
    monkeypatch.setattr(
        commentary,
        "call_provider",
        lambda evidence: (calls.append(1) or result, {"input": 1, "output": 1}),
    )
    report = commentary.generate(prepared)
    assert report["source"] == "rules" and report["status"] in (
        "incomplete",
        "invalid_output",
    )
    assert len(report["sections"]) == 8
    assert commentary.generate(prepared) == report
    assert len(calls) == 1


def test_public_get_and_unauthorized_post_never_generate(prepared, panel, monkeypatch):
    monkeypatch.setattr(
        commentary, "call_provider", lambda *a: pytest.fail("must not call")
    )
    with TestClient(app) as client:
        get = client.get("/api/v1/stocks/FPT/research-commentary")
        assert get.status_code == 200 and get.json()["status"] == "not_generated"
        denied = client.post(
            "/api/v1/stocks/FPT/research-commentary", json={"analysis_id": prepared}
        )
        assert denied.status_code == 403
        mismatch = client.post(
            "/api/v1/stocks/FPT/research-commentary",
            headers={"Authorization": "Bearer server-secret"},
            json={"analysis_id": "f" * 32},
        )
        assert mismatch.status_code == 409
    with panel() as db:
        assert db.scalar(select(func.count()).select_from(ResearchDailyBudget)) == 0


def test_daily_limit_applies_across_symbols(prepared, panel, monkeypatch):
    monkeypatch.setattr(settings, "research_daily_limit", 1)
    monkeypatch.setattr(commentary, "call_provider", lambda e: (valid_response(), None))
    commentary.generate(prepared)
    monkeypatch.setattr(settings, "llm_enabled", False)
    other = jobs.build("VCB")["results"][0]["id"]
    monkeypatch.setattr(settings, "llm_enabled", True)
    with pytest.raises(commentary.GenerationError) as exc:
        commentary.generate(other)
    assert exc.value.code == 429
    assert commentary.generate(prepared)["status"] == "ready"


def test_operator_revalidation_keeps_original_and_never_calls_ai_again(
    prepared, panel, monkeypatch
):
    validate = commentary.validate_output
    monkeypatch.setattr(
        commentary,
        "call_provider",
        lambda e: (valid_response(), {"input": 100, "output": 300}),
    )
    monkeypatch.setattr(
        commentary,
        "validate_output",
        lambda *a: (_ for _ in ()).throw(ValueError("length")),
    )
    original = commentary.generate(prepared)
    assert original["status"] == "invalid_output"
    monkeypatch.setattr(commentary, "validate_output", validate)
    monkeypatch.setattr(
        commentary, "call_provider", lambda *a: pytest.fail("must not call")
    )
    checked = commentary.revalidate_failed(prepared)
    assert checked["status"] == "ready" and checked["id"] != original["id"]
    assert checked["revalidated_from"] == original["id"]
    assert "_raw_output" not in checked
    assert commentary.generate(prepared)["id"] == checked["id"]
    with panel() as db:
        assert db.get(ResearchCommentary, original["id"]).status == "invalid_output"
        assert db.scalar(select(ResearchDailyBudget)).used == 1


def test_operator_retry_is_explicit_and_counted(prepared, panel, monkeypatch):
    monkeypatch.setattr(commentary, "call_provider", lambda e: (None, None))
    first = commentary.generate(prepared)
    monkeypatch.setattr(commentary, "call_provider", lambda e: (valid_response(), None))
    assert commentary.generate(prepared)["id"] == first["id"]
    retried = commentary.generate(prepared, retry_failed=True)
    assert retried["status"] == "ready" and retried["retry_of"] == first["id"]
    assert commentary.generate(prepared)["id"] == retried["id"]
    assert commentary.generate(prepared, retry_failed=True)["id"] == retried["id"]
    with panel() as db:
        assert db.scalar(select(ResearchDailyBudget)).used == 2


def test_length_compaction_preserves_risk_and_limitations(prepared, panel):
    with panel() as db:
        evidence = packet(db.get(ResearchAnalysis, prepared))
    raw = json.loads(valid_response())
    raw["sections"][2]["paragraphs"][0]["text"] += (
        "Đây là một góc nhìn bổ sung về hiệu quả kinh doanh dựa trên dữ kiện đã quan sát. "
        * 30
    )
    result, count = commentary.validate_output(json.dumps(raw), evidence)
    assert 900 <= count <= 1400
    for index in (0, 6, 7):
        expected = (
            raw["sections"][index]["paragraphs"][0]["text"]
            .replace("{{f001}}", evidence["facts"]["f001"]["display"])
            .strip()
        )
        assert result[index]["paragraphs"][0]["text"] == expected


def test_fiscal_year_is_bound_to_existing_evidence(prepared, panel):
    with panel() as db:
        evidence = packet(db.get(ResearchAnalysis, prepared))
    fy = next(
        f["display"]
        for f in evidence["facts"].values()
        if f["display"].startswith("FY") and len(f["display"]) == 6
    )
    raw = json.loads(valid_response())
    raw["sections"][1]["paragraphs"][0]["text"] += " Kỳ quan sát là " + fy + "."
    commentary.validate_output(json.dumps(raw), evidence)
    raw["sections"][1]["paragraphs"][0]["text"] += " Kỳ quan sát là FY2099."
    with pytest.raises(ValueError, match="unsupported_literal"):
        commentary.validate_output(json.dumps(raw), evidence)
