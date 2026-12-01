"""VCI quarterly validation, adapted from invest-system. No implicit data fetch."""

from __future__ import annotations

from dataclasses import dataclass, field

import pandas as pd

BALANCE_TOLERANCE = 0.01
MIN_TOTAL_ASSETS = 1e9


@dataclass
class QuarterlyResult:
    symbol: str
    frame: (
        pd.DataFrame
    )  # moi dong mot quy: symbol, year, quarter, published_at, chi tieu...
    mapping: dict[str, str] = field(
        default_factory=dict
    )  # field -> "income.isa22 attributable_to_parent_company"
    rejected: list[str] = field(
        default_factory=list
    )  # "2024-Q3: TS != No + VCSH (lech 3.1%)"
    errors: list[str] = field(default_factory=list)  # loi muc ma -> khong dung duoc


def validate(result: QuarterlyResult, company_type: str | None) -> QuarterlyResult:
    """Loai quy sai phuong trinh can doi / sai don vi; loi muc ma neu thieu doanh thu dung loai DN."""
    frame = result.frame
    if frame.empty:
        result.errors.append("không có quý nào")
        return result
    top_line = (
        ("total_operating_income", "net_interest_income")
        if company_type == "BANK"
        else ("revenue",)
    )
    if not any(c in frame.columns and frame[c].notna().any() for c in top_line):
        result.errors.append(
            f"thiếu chỉ tiêu doanh thu theo loại DN ({' / '.join(top_line)})"
        )
    needed = {"total_assets", "total_liabilities", "equity"}
    if not needed.issubset(frame.columns):
        result.errors.append(
            f"thiếu {sorted(needed - set(frame.columns))} để kiểm tra TS = Nợ + VCSH"
        )
        return result
    assets, liabilities, equity = (
        frame[c] for c in ("total_assets", "total_liabilities", "equity")
    )
    gap = (liabilities + equity - assets).abs() / assets.where(assets > 0)
    unit_ok = assets >= MIN_TOTAL_ASSETS
    ok = (gap <= BALANCE_TOLERANCE) & unit_ok
    for idx in frame.index[~ok]:
        label = f"{frame.at[idx, 'year']}-Q{frame.at[idx, 'quarter']}"
        if pd.isna(assets[idx]) or pd.isna(gap[idx]):
            result.rejected.append(f"{label}: thiếu TS/Nợ/VCSH")
        elif not unit_ok[idx]:
            result.rejected.append(
                f"{label}: tổng tài sản {assets[idx]:,.0f} < 1 tỷ (sai đơn vị?)"
            )
        else:
            result.rejected.append(f"{label}: TS ≠ Nợ + VCSH (lệch {gap[idx]:.1%})")
    result.frame = frame[ok].reset_index(drop=True)
    if result.frame.empty:
        result.errors.append("không quý nào qua kiểm tra")
    return result
