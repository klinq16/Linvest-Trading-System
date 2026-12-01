"""Operator-run export bridge. Reads trusted arminer code/data; never imports its app.

Only the existing pure ratio calculation function is evaluated; source files, datasets,
and the ratio function hash are recorded. Production consumes the output bundle only.
"""

import argparse
import ast
import gzip
import hashlib
import io
import json
from pathlib import Path

import numpy as np
import pandas as pd


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def gzip_writer(path: Path):
    """Text gzip writer with a fixed header so identical data hashes identically."""
    raw = gzip.GzipFile(filename="", mode="wb", fileobj=open(path, "wb"), mtime=0)
    return io.TextIOWrapper(_ClosingGzip(raw), encoding="utf-8")


class _ClosingGzip(io.RawIOBase):
    """Closes the underlying file handle together with the gzip stream."""

    def __init__(self, stream):
        self._stream = stream

    def writable(self):
        return True

    def write(self, data):
        return self._stream.write(data)

    def close(self):
        if not self.closed:
            handle = self._stream.fileobj
            self._stream.close()
            handle.close()
        super().close()


def write_json(path: Path, value):
    path.write_text(
        json.dumps(value, ensure_ascii=False, allow_nan=False), encoding="utf-8"
    )


def deduplicate_annuals(path: Path) -> tuple[int, list[tuple[str, int]]]:
    hashes, ambiguous = {}, set()
    with gzip.open(path, "rt", encoding="utf-8") as stream:
        for line in stream:
            row = json.loads(line)
            key = (row["ticker"], row["year"])
            fingerprint = hashlib.sha256(
                json.dumps(row, sort_keys=True).encode()
            ).hexdigest()
            if key in hashes and hashes[key] != fingerprint:
                ambiguous.add(key)
            hashes[key] = fingerprint
    target = path.with_suffix(".deduplicated.gz")
    written = set()
    with (
        gzip.open(path, "rt", encoding="utf-8") as stream,
        gzip_writer(target) as output,
    ):
        for line in stream:
            row = json.loads(line)
            key = (row["ticker"], row["year"])
            if key not in ambiguous and key not in written:
                output.write(line)
                written.add(key)
    target.replace(path)
    return len(written), sorted(ambiguous)


def export(source: Path, output: Path, start_year: int):
    output.mkdir(parents=True, exist_ok=True)
    ratio_path = source / "src/arminer/export/financial_excel.py"
    tree = ast.parse(ratio_path.read_text(encoding="utf-8"))
    catalog_node = next(
        n
        for n in tree.body
        if isinstance(n, ast.Assign)
        and any(
            isinstance(t, ast.Name) and t.id == "FINANCIAL_RATIOS" for t in n.targets
        )
    )
    ratio_catalog = ast.literal_eval(catalog_node.value)
    function = next(
        n
        for n in tree.body
        if isinstance(n, ast.FunctionDef) and n.name == "compute_financial_ratios"
    )
    namespace = {"pd": pd, "np": np}
    exec(
        compile(ast.Module(body=[function], type_ignores=[]), str(ratio_path), "exec"),
        namespace,
    )
    calculate = namespace["compute_financial_ratios"]
    companies = pd.read_csv(source / "danh_sach_doanh_nghiep_niem_yet.csv").fillna("")
    symbols = {}
    for row in companies.to_dict("records"):
        values = list(row.values())
        ticker = str(values[0]).strip().upper()
        symbols[ticker] = dict(
            ticker=ticker,
            name=str(values[1]),
            exchange=str(values[3]).replace("HSX", "HOSE"),
            sector=str(values[4]) or "Chưa phân loại",
            industry=str(values[5]) or "Chưa phân loại",
            icb4=str(values[7]) or "Chưa phân loại",
            website=str(values[10]),
        )
    item_catalog, source_hashes = {}, {}
    count, conflict_count = 0, 0
    with gzip_writer(output / "annuals.jsonl.gz") as target:
        for exchange in ("HSX", "HNX", "UPCOM"):
            frames = []
            for statement in ("balance_sheet", "income_statement", "cash_flow"):
                path = (
                    source
                    / "src/arminer/data/bctc_data"
                    / statement
                    / f"{exchange}.parquet"
                )
                source_hashes[str(path.relative_to(source))] = digest(path)
                df = pd.read_parquet(
                    path, columns=["ticker", "year", "item_code", "item_name", "value"]
                )
                df = df.loc[df.year >= start_year].copy()
                for code, name in (
                    df[["item_code", "item_name"]]
                    .drop_duplicates("item_code")
                    .itertuples(index=False, name=None)
                ):
                    item_catalog[code] = {
                        "name": name,
                        "statement": statement,
                        "unit": "Nguồn gốc; xem chú thích chỉ tiêu",
                    }
                frames.append(df)
            raw = pd.concat(frames, ignore_index=True)
            keys = ["ticker", "year", "item_code"]
            conflicts = raw.groupby(keys).value.nunique().loc[lambda s: s > 1]
            conflict_count += len(conflicts)
            if len(conflicts):
                # Don't silently select conflicting source facts for a ratio calculation.
                index = pd.MultiIndex.from_frame(raw[keys])
                raw = raw.loc[~index.isin(conflicts.index)]
            pivot = raw.pivot_table(
                index=["ticker", "year"],
                columns="item_code",
                values="value",
                aggfunc="first",
            ).reset_index()
            computed = calculate(pivot)
            ratio_cols = [c for c in ratio_catalog if c in computed.columns]
            ratio_records = (
                computed[["ticker", "year", *ratio_cols]]
                .replace([np.inf, -np.inf], np.nan)
                .to_json(orient="records")
            )
            ratios = {
                (r["ticker"], r["year"]): {
                    k: v for k, v in r.items() if k in ratio_cols and v is not None
                }
                for r in json.loads(ratio_records)
            }
            raw_columns = [c for c in pivot.columns if c not in ("ticker", "year")]
            for row in json.loads(pivot.to_json(orient="records")):
                ticker, year = row["ticker"], int(row["year"])
                if ticker not in symbols:
                    symbols[ticker] = dict(
                        ticker=ticker,
                        name=ticker,
                        exchange=exchange.replace("HSX", "HOSE"),
                        sector="Chưa phân loại",
                        industry="Chưa phân loại",
                        icb4="Chưa phân loại",
                        website="",
                    )
                values = {k: row[k] for k in raw_columns if row[k] is not None}
                target.write(
                    json.dumps(
                        dict(
                            ticker=ticker,
                            year=year,
                            values=values,
                            ratios=ratios[(ticker, year)],
                        ),
                        ensure_ascii=False,
                        allow_nan=False,
                    )
                    + "\n"
                )
                count += 1
            print(f"Exported {exchange}: {len(pivot)} annual records")
    count, ambiguous = deduplicate_annuals(output / "annuals.jsonl.gz")
    write_json(
        output / "symbols.json", sorted(symbols.values(), key=lambda r: r["ticker"])
    )
    write_json(
        output / "catalog.json", {"items": item_catalog, "ratios": ratio_catalog}
    )
    manifest = {
        "schema_version": 1,
        "source": "vn-annual-report-miner",
        "start_year": start_year,
        "rows": count,
        "ratio_catalog_count": len(ratio_catalog),
        "excluded_conflicts": conflict_count,
        "excluded_annual_conflicts": len(ambiguous),
        "ambiguous_ticker_years": ambiguous,
        "source_sha256": source_hashes,
        "ratio_source_sha256": digest(ratio_path),
        "published_at": None,
        "notes": [
            "BCTC năm; không có ngày công bố hoặc vintage.",
            "ROA/ROE theo công thức arminer; không mặc định dùng mẫu số bình quân.",
            "Tỷ số là kết quả từ nguồn, chưa audit toàn bộ 116 công thức theo từng loại doanh nghiệp.",
            f"Loại {len(ambiguous)} mã/năm có bản ghi khác nhau giữa các sàn; không tùy chọn một bản làm dữ liệu chính.",
        ],
        "sha256": {
            name: digest(output / name)
            for name in ("annuals.jsonl.gz", "symbols.json", "catalog.json")
        },
    }
    write_json(output / "manifest.json", manifest)
    print(
        f"Bundle ready: {count} annual rows; {conflict_count} conflicting facts excluded"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--start-year", type=int, default=2020)
    args = parser.parse_args()
    export(args.source.resolve(), args.output.resolve(), args.start_year)
