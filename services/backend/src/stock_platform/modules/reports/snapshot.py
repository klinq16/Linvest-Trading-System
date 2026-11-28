import json
import re
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

from stock_platform.core.settings import PROJECT_ROOT

REPORT_DIR = PROJECT_ROOT / "data" / "reports"


def report_path(identifier: str, suffix: str = ".json") -> Path:
    if not re.fullmatch(r"[a-f0-9]{32}", identifier):
        raise ValueError("Invalid report ID")
    return REPORT_DIR / (identifier + suffix)


def save_report(data: dict) -> dict:
    REPORT_DIR.mkdir(parents=True, exist_ok=True)
    # Bounded opportunistic cleanup; IDs are validated before deleting sibling PDFs.
    for old in list(REPORT_DIR.glob("*.json"))[:1000]:
        if (
            re.fullmatch(r"[a-f0-9]{32}", old.stem)
            and time.time() - old.stat().st_mtime > 86400
        ):
            old.unlink(missing_ok=True)
            old.with_suffix(".pdf").unlink(missing_ok=True)
            old.with_suffix(".linvest.pdf").unlink(missing_ok=True)
    identifier = uuid4().hex
    now = datetime.now(timezone.utc)
    snapshot = {
        **data,
        "id": identifier,
        "created_at": now.isoformat(),
        "expires_at": (now + timedelta(hours=24)).isoformat(),
    }
    path = report_path(identifier)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(
        json.dumps(snapshot, ensure_ascii=False, allow_nan=False), encoding="utf-8"
    )
    temporary.replace(path)
    return snapshot


def read_report(identifier: str) -> dict:
    path = report_path(identifier)
    if not path.is_file():
        raise FileNotFoundError("Report not found")
    data = json.loads(path.read_text(encoding="utf-8"))
    if datetime.fromisoformat(data["expires_at"]) <= datetime.now(timezone.utc):
        raise TimeoutError("Report expired")
    return data
