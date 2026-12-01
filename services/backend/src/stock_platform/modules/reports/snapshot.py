import json
import re
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import uuid4

from sqlalchemy import delete, select
from sqlalchemy.orm import defer

from stock_platform.core.settings import PROJECT_ROOT
from stock_platform.persistence.models import ReportSnapshot

REPORT_DIR = PROJECT_ROOT / "data" / "reports"


def report_path(identifier: str, suffix: str = ".json") -> Path:
    if not re.fullmatch(r"[a-f0-9]{32}", identifier):
        raise ValueError("Invalid report ID")
    return REPORT_DIR / (identifier + suffix)


def save_report(data: dict, db=None) -> dict:
    identifier = uuid4().hex
    now = datetime.now(UTC)
    snapshot = {
        **data,
        "id": identifier,
        "created_at": now.isoformat(),
        "expires_at": (now + timedelta(hours=24)).isoformat(),
    }
    # Round-trip rejects NaN/Infinity and isolates the immutable snapshot.
    snapshot = json.loads(json.dumps(snapshot, ensure_ascii=False, allow_nan=False))
    if db is not None:
        expired = (
            select(ReportSnapshot.id)
            .where(ReportSnapshot.expires_at <= now.isoformat())
            .limit(100)
        )
        db.execute(delete(ReportSnapshot).where(ReportSnapshot.id.in_(expired)))
        db.add(
            ReportSnapshot(
                id=identifier, expires_at=snapshot["expires_at"], payload=snapshot
            )
        )
        db.commit()
        return snapshot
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
    path = report_path(identifier)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(
        json.dumps(snapshot, ensure_ascii=False, allow_nan=False), encoding="utf-8"
    )
    temporary.replace(path)
    return snapshot


def read_report(identifier: str, db=None) -> dict:
    path = report_path(identifier)
    if db is not None:
        row = db.scalars(
            select(ReportSnapshot)
            .options(defer(ReportSnapshot.pdf))
            .where(ReportSnapshot.id == identifier)
        ).first()
        if row is None:
            raise FileNotFoundError("Report not found")
        data = row.payload
        if datetime.fromisoformat(row.expires_at) <= datetime.now(UTC):
            raise TimeoutError("Report expired")
        return data
    if not path.is_file():
        raise FileNotFoundError("Report not found")
    data = json.loads(path.read_text(encoding="utf-8"))
    if datetime.fromisoformat(data["expires_at"]) <= datetime.now(UTC):
        raise TimeoutError("Report expired")
    return data


def read_pdf(identifier, db):
    return db.scalar(select(ReportSnapshot.pdf).where(ReportSnapshot.id == identifier))


def save_pdf(identifier, pdf, db):
    from sqlalchemy import update

    db.execute(
        update(ReportSnapshot)
        .where(
            ReportSnapshot.id == identifier,
            ReportSnapshot.expires_at > datetime.now(UTC).isoformat(),
        )
        .values(pdf=pdf)
    )
    db.commit()
