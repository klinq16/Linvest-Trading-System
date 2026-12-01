"""FRED series metadata used by the ported macro scoring formulas."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Series:
    series_id: str
    label: str
    unit: str
    note: str = ""

    @property
    def url(self):
        return "https://fred.stlouisfed.org/series/" + self.series_id


SERIES = {
    "fed_funds": Series("FEDFUNDS", "Lãi suất Fed Funds", "%"),
    "ust_10y": Series("DGS10", "Lợi suất TPCP Mỹ 10 năm", "%"),
    "usd_broad": Series(
        "DTWEXBGS", "Chỉ số USD rộng của Fed", "điểm", "Không phải DXY."
    ),
    "brent": Series("DCOILBRENTEU", "Giá dầu Brent", "USD/thùng"),
    "vix": Series("VIXCLS", "Chỉ số biến động VIX", "điểm"),
}
