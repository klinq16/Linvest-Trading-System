import gzip
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import insert, update

from stock_platform.persistence.database import Session
from stock_platform.persistence.models import Annual, Catalog, Dataset, Symbol


def import_bundle(path: Path, dry_run: bool = False) -> dict:
    manifest = json.loads((path / "manifest.json").read_text(encoding="utf-8"))
    for name, digest in manifest["sha256"].items():
        target = (path / name).resolve()
        if (
            not target.is_relative_to(path.resolve())
            or hashlib.sha256(target.read_bytes()).hexdigest() != digest
        ):
            raise ValueError("Invalid bundle checksum or path")
    dataset_id = hashlib.sha256(
        json.dumps(manifest["sha256"], sort_keys=True).encode()
    ).hexdigest()
    keys = set()
    with gzip.open(path / "annuals.jsonl.gz", "rt", encoding="utf-8") as f:
        for line in f:
            row = json.loads(line)
            key = (row["ticker"], row["year"])
            if key in keys:
                raise ValueError("Duplicate ticker/year in bundle")
            keys.add(key)
    if len(keys) != manifest["rows"]:
        raise ValueError("Bundle row count mismatch")
    if dry_run:
        return {"valid": True, "dataset_id": dataset_id, "rows": manifest["rows"]}
    with Session.begin() as db:
        existing = db.get(Dataset, dataset_id)
        if existing:
            db.execute(update(Dataset).values(active=False))
            existing.active = True
            return {"dataset_id": dataset_id, "reused": True, "rows": manifest["rows"]}
        db.add(
            Dataset(
                id=dataset_id,
                active=False,
                created_at=datetime.now(timezone.utc).isoformat(),
                manifest=manifest,
            )
        )
        db.flush()
        symbols = json.loads((path / "symbols.json").read_text(encoding="utf-8"))
        db.execute(insert(Symbol), [{"dataset_id": dataset_id, **s} for s in symbols])
        db.add(
            Catalog(
                dataset_id=dataset_id,
                data=json.loads((path / "catalog.json").read_text(encoding="utf-8")),
            )
        )
        with gzip.open(path / "annuals.jsonl.gz", "rt", encoding="utf-8") as f:
            batch = []
            count = 0
            for line in f:
                batch.append({"dataset_id": dataset_id, **json.loads(line)})
                count += 1
                if len(batch) >= 200:
                    db.execute(insert(Annual), batch)
                    batch = []
            if batch:
                db.execute(insert(Annual), batch)
        if count != manifest["rows"]:
            raise ValueError("Bundle row count mismatch")
        db.execute(update(Dataset).values(active=False))
        db.flush()
        db.execute(update(Dataset).where(Dataset.id == dataset_id).values(active=True))
    return {"dataset_id": dataset_id, "rows": count, "reused": False}
