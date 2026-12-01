"""Read the immutable imported bundle locally only when its checksum matches DB."""

import gzip
import hashlib
import json
from types import SimpleNamespace

from stock_platform.core.settings import PROJECT_ROOT

BUNDLE_ROOT = PROJECT_ROOT / "data" / "incoming" / "arminer"


def imported_annuals(dataset):
    hashes = dataset.manifest.get("sha256", {})
    expected = hashes.get("annuals.jsonl.gz")
    identity = hashlib.sha256(json.dumps(hashes, sort_keys=True).encode()).hexdigest()
    path = BUNDLE_ROOT / "annuals.jsonl.gz"
    if not expected or identity != dataset.id or not path.is_file():
        return None
    h = hashlib.sha256()
    handle = path.open("rb")
    for block in iter(lambda: handle.read(1024 * 1024), b""):
        h.update(block)
    if h.hexdigest() != expected:
        handle.close()
        return None
    handle.seek(0)

    def rows():
        with handle, gzip.open(handle, "rt", encoding="utf-8") as source:
            for line in source:
                row = json.loads(line)
                yield SimpleNamespace(
                    ticker=row["ticker"],
                    year=int(row["year"]),
                    values=row["values"],
                    ratios=row.get("ratios", {}),
                )

    return rows()
