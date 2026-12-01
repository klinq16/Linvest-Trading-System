from __future__ import annotations

import unicodedata
from dataclasses import dataclass, field

import pandas as pd

NONFIN_FIELDS = [
    "revenue",
    "cogs",
    "gross_profit",
    "selling_expense",
    "admin_expense",
    "operating_profit",
    "financial_income",
    "interest_expense",
    "pbt",
    "tax",
    "net_income",
    "net_income_parent",
    "depreciation",
    "cash",
    "short_investments",
    "receivables",
    "inventory",
    "current_assets",
    "fixed_assets",
    "total_assets",
    "current_liabilities",
    "short_debt",
    "long_debt",
    "total_liabilities",
    "equity",
    "minority_interest",
    "cfo",
    "capex",
    "cfi",
    "cff",
    "dividends_paid",
]

BANK_FIELDS = [
    "net_interest_income",
    "fee_income",
    "total_operating_income",
    "operating_expense",
    "provision",
    "loans",
    "deposits",
]

STANDARD_FIELDS = list(dict.fromkeys(NONFIN_FIELDS + BANK_FIELDS))

_VNSTOCK_CANDIDATES: dict[str, tuple[str, list[str], list[str]]] = {
    # field: (bao cao, ten cot chinh xac, tu khoa bat buoc cung xuat hien)
    "revenue": ("income", ["revenue", "net_sales", "net_revenue"], ["net", "revenue"]),
    "cogs": ("income", ["cost_of_goods_sold", "cost_of_sales"], ["cost", "sold"]),
    "gross_profit": ("income", ["gross_profit"], ["gross", "profit"]),
    "selling_expense": ("income", ["selling_expenses"], ["selling", "expense"]),
    "admin_expense": (
        "income",
        ["general_and_admin_expenses", "general_administrative_expenses"],
        ["admin", "expense"],
    ),
    "operating_profit": (
        "income",
        ["operating_profit", "net_operating_profit", "operating_profit_loss"],
        ["operating", "profit"],
    ),
    "financial_income": (
        "income",
        ["financial_income", "financial_revenue"],
        ["financial", "income"],
    ),
    "interest_expense": (
        "income",
        ["interest_expenses", "of_which_interest_expenses"],
        ["interest", "expense"],
    ),
    "pbt": (
        "income",
        ["profit_before_tax", "accounting_profit_before_tax"],
        ["before", "tax"],
    ),
    "tax": (
        "income",
        ["corporate_income_tax", "business_income_tax"],
        ["income", "tax"],
    ),
    "net_income": (
        "income",
        ["net_profit", "profit_after_tax"],
        ["profit", "after", "tax"],
    ),
    "net_income_parent": (
        "income",
        [
            "attributable_to_parent_company",
            "net_profit_attributable_to_the_parent_company",
            "profit_after_tax_for_shareholders_of_the_parent_company",
        ],
        ["parent"],
    ),
    "depreciation": (
        "cashflow",
        ["depreciation_and_amortisation", "depreciation_and_amortization"],
        ["depreciation"],
    ),
    "cash": ("balance", ["cash_and_cash_equivalents"], ["cash", "equivalent"]),
    "short_investments": (
        "balance",
        ["short_term_investments", "short_term_financial_investments"],
        ["short", "investment"],
    ),
    "receivables": (
        "balance",
        ["short_term_receivables", "accounts_receivable"],
        ["short", "receivable"],
    ),
    "inventory": (
        "balance",
        ["inventories", "net_inventories", "inventory"],
        ["inventor"],
    ),
    "current_assets": (
        "balance",
        ["current_assets", "short_term_assets"],
        ["current", "assets"],
    ),
    "fixed_assets": ("balance", ["fixed_assets"], ["fixed", "assets"]),
    "total_assets": ("balance", ["total_assets"], ["total", "assets"]),
    "current_liabilities": (
        "balance",
        ["current_liabilities", "short_term_liabilities"],
        ["current", "liabilities"],
    ),
    "short_debt": (
        "balance",
        [
            "short_term_borrowings",
            "short_term_loans",
            "short_term_borrowings_and_finance_lease_liabilities",
        ],
        ["short", "borrowing"],
    ),
    "long_debt": (
        "balance",
        [
            "long_term_borrowings",
            "long_term_loans",
            "long_term_borrowings_and_finance_lease_liabilities",
        ],
        ["long", "borrowing"],
    ),
    "total_liabilities": (
        "balance",
        ["liabilities", "total_liabilities"],
        ["liabilities"],
    ),
    "equity": (
        "balance",
        [
            "owners_equity",
            "owners_equity_2",
            "owners_equity_3",
            "equity",
            "capital_and_reserves",
        ],
        ["equity"],
    ),
    "minority_interest": (
        "balance",
        ["minority_interests", "non_controlling_interests"],
        ["minority"],
    ),
    "cfo": (
        "cashflow",
        ["operating_cash_flow", "net_cash_flows_from_operating_activities"],
        ["operating", "activities"],
    ),
    "capex": (
        "cashflow",
        [
            "purchase_of_fixed_assets",
            "purchases_of_fixed_assets_and_other_long_term_assets",
        ],
        ["purchase", "fixed"],
    ),
    "cfi": (
        "cashflow",
        ["investing_cash_flow", "net_cash_flows_from_investing_activities"],
        ["investing", "activities"],
    ),
    "cff": (
        "cashflow",
        ["financing_cash_flow", "net_cash_flows_from_financing_activities"],
        ["financing", "activities"],
    ),
    "dividends_paid": (
        "cashflow",
        ["dividends_paid", "dividends_paid_to_owners"],
        ["dividend"],
    ),
    "net_interest_income": (
        "income",
        ["net_interest_income"],
        ["net", "interest", "income"],
    ),
    "fee_income": ("income", ["net_fee_and_commission_income"], ["fee", "commission"]),
    "total_operating_income": (
        "income",
        ["total_operating_income"],
        ["total", "operating", "income"],
    ),
    "operating_expense": (
        "income",
        ["general_and_administrative_expenses", "operating_expenses"],
        ["operating", "expenses"],
    ),
    "provision": ("income", ["provision_for_credit_losses"], ["provision", "credit"]),
    "loans": (
        "balance",
        ["loans_advances_and_finance_leases_to_customers"],
        ["loans", "customers"],
    ),
    "deposits": ("balance", ["deposits_from_customers"], ["deposits", "customers"]),
}

_VI_PATTERNS: dict[str, list[str]] = {
    "revenue": [r"^doanh thu thuan( ve ban hang)?", r"^doanh thu thuan"],
    "cogs": [r"^gia von hang ban"],
    "gross_profit": [r"^loi nhuan gop"],
    "selling_expense": [r"^chi phi ban hang"],
    "admin_expense": [r"^chi phi quan ly doanh nghiep"],
    "operating_profit": [r"^loi nhuan thuan tu hoat dong kinh doanh"],
    "financial_income": [r"^doanh thu hoat dong tai chinh"],
    "interest_expense": [r"chi phi lai vay"],
    "pbt": [r"^tong loi nhuan ke toan truoc thue", r"^loi nhuan truoc thue"],
    "net_income": [
        r"^loi nhuan sau thue thu nhap doanh nghiep",
        r"^loi nhuan sau thue",
    ],
    "net_income_parent": [r"cong ty me", r"chu so huu cua (cong ty|ngan hang) me"],
    "depreciation": [r"^khau hao"],
    "cash": [r"^tien va cac khoan tuong duong tien"],
    "inventory": [r"^hang ton kho"],
    "receivables": [r"^cac khoan phai thu ngan han"],
    "current_assets": [r"^tai san ngan han"],
    "fixed_assets": [r"^tai san co dinh"],
    "total_assets": [r"^tong (cong )?tai san"],
    "current_liabilities": [r"^no ngan han"],
    "short_debt": [r"^vay va no thue tai chinh ngan han", r"^vay ngan han"],
    "long_debt": [r"^vay va no thue tai chinh dai han", r"^vay dai han"],
    "total_liabilities": [r"^no phai tra"],
    "equity": [r"^von chu so huu", r"^von va cac quy"],
    "cfo": [r"^luu chuyen tien thuan tu hoat dong kinh doanh"],
    "capex": [r"^tien chi (de )?mua sam, xay dung tai san co dinh"],
    "cfi": [r"^luu chuyen tien thuan tu hoat dong dau tu"],
    "cff": [r"^luu chuyen tien thuan tu hoat dong tai chinh"],
    "dividends_paid": [r"co tuc, loi nhuan da tra"],
    "net_interest_income": [r"^thu nhap lai thuan"],
    "fee_income": [r"^lai thuan tu hoat dong dich vu"],
    "total_operating_income": [r"^tong thu nhap hoat dong"],
    "operating_expense": [r"^chi phi hoat dong"],
    "provision": [r"^chi phi du phong rui ro tin dung"],
    "loans": [r"^cho vay khach hang"],
    "deposits": [r"^tien gui cua khach hang"],
}


def strip_accents(text: str) -> str:
    text = unicodedata.normalize("NFD", str(text))
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    return text.replace("đ", "d").replace("Đ", "D").lower().strip()


@dataclass
class StandardFinancials:
    """BCTC nam da chuan hoa. `frame`: index = nam (int, tang dan), cot = field chuan."""

    symbol: str
    frame: pd.DataFrame
    source: str
    mapping: dict[str, str] = field(default_factory=dict)  # field -> ten cot goc
    ratios_history: pd.DataFrame = field(
        default_factory=pd.DataFrame
    )  # nam x (pe, pb, roe...)
    notes: list[str] = field(default_factory=list)

    @property
    def empty(self) -> bool:
        return self.frame is None or self.frame.empty

    @property
    def years(self) -> list[int]:
        return [] if self.empty else [int(y) for y in self.frame.index]

    def get(self, name: str, year: int | None = None):
        """Gia tri mot chi tieu (nam gan nhat neu khong chi dinh). None neu khong co."""
        if self.empty or name not in self.frame.columns:
            return None
        series = self.frame[name]
        if year is None:
            # Never substitute an older year's value into the latest balance sheet.
            return (
                None
                if series.empty or pd.isna(series.iloc[-1])
                else float(series.iloc[-1])
            )
        if year not in series.index or pd.isna(series.loc[year]):
            return None
        return float(series.loc[year])

    def series(self, name: str) -> pd.Series:
        if self.empty or name not in self.frame.columns:
            return pd.Series(dtype=float)
        return pd.to_numeric(self.frame[name], errors="coerce")

    def last_year(self) -> int | None:
        return self.years[-1] if self.years else None


def standardize_long_vi(
    symbol: str, long: pd.DataFrame, source: str
) -> StandardFinancials:
    """Bang dai (ticker, year, item_name, value) ten tieng Viet -> StandardFinancials.
    Dung cho vnfinancialdata va bat ky nguon nao co ten chi tieu theo mau BCTC VN."""
    if long is None or long.empty:
        return StandardFinancials(symbol.upper(), pd.DataFrame(), source)
    long = long.copy()
    long["norm"] = long["item_name"].map(strip_accents)
    long["year"] = pd.to_numeric(long["year"], errors="coerce")
    out, mapping = {}, {}
    for fld, patterns in _VI_PATTERNS.items():
        for pat in patterns:
            hit = long[
                long["norm"].str.contains(pat.replace("(", "(?:"), regex=True, na=False)
            ]
            if hit.empty:
                continue
            first_name = hit["item_name"].iloc[0]
            rows = hit[hit["item_name"] == first_name]
            series = rows.groupby("year")["value"].last()
            out[fld] = pd.to_numeric(series, errors="coerce")
            mapping[fld] = f"{source}: {first_name}"
            break
    frame = pd.DataFrame(out).sort_index()
    frame = frame[frame.index.notna()]
    frame.index = frame.index.astype(int)
    if "capex" in frame.columns:
        frame["capex"] = -frame["capex"].abs()
    return StandardFinancials(symbol.upper(), frame, source, mapping)
