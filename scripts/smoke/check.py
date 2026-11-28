"""Read-only checks against the running API; no keys needed."""

import argparse
import json
from io import BytesIO

import httpx
from openpyxl import load_workbook


def run(base_url: str):
    with httpx.Client(base_url=base_url.rstrip("/"), timeout=40) as client:
        for path in [
            "/health",
            "/ready",
            "/api/v1/market/overview",
            "/api/v1/stocks/FPT/overview",
            "/api/v1/stocks/FPT/financials",
            "/api/v1/stocks/FPT/peers",
            "/api/v1/stocks/FPT/news",
        ]:
            response = client.get(path)
            response.raise_for_status()
            data = response.json()
            print(
                json.dumps(
                    {
                        "path": path,
                        "status": response.status_code,
                        "items": len(data.get("items", [])),
                        "symbols": data.get("symbols"),
                    }
                )
            )
        response = client.get("/api/v1/stocks/FPT/export.xlsx")
        response.raise_for_status()
        workbook = load_workbook(BytesIO(response.content))
        assert len(workbook.sheetnames) == 5
        print(
            json.dumps(
                {
                    "excel_status": response.status_code,
                    "bytes": len(response.content),
                    "sheets": len(workbook.sheetnames),
                }
            )
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--api", default="http://127.0.0.1:8100")
    run(parser.parse_args().api)
