from dataclasses import dataclass, field

import pandas as pd

INDICATORS = {
    "gdp_growth": ("Tăng trưởng GDP thực", "%", "NY.GDP.MKTP.KD.ZG"),
    "cpi": ("Lạm phát CPI bình quân", "%", "FP.CPI.TOTL.ZG"),
    "policy_rate": ("Lãi suất tái cấp vốn", "%", None),
    "credit_growth": ("Tăng trưởng tín dụng", "%", None),
    "usd_vnd": ("Tỷ giá USD/VND", "VND", "PA.NUS.FCRF"),
    "gov_bond_10y": ("Lợi suất TPCP 10 năm", "%", None),
    "usd_vnd_ytd": ("Thay đổi tỷ giá từ đầu năm", "%", None),
}


@dataclass
class MacroData:
    latest: dict = field(default_factory=dict)
    history: dict[str, pd.Series] = field(default_factory=dict)
    notes: list[str] = field(default_factory=list)
