from io import BytesIO

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill

from stock_platform.modules.financials.service import annuals, applicable_ratio
from stock_platform.persistence.models import Catalog
from stock_platform.core.brand import DISCLAIMER, NAME, SLOGAN


def safe_cell(value):
    # Spreadsheet text must not be interpreted as a formula.
    if isinstance(value, str) and value.startswith(("=", "+", "-", "@")):
        return "'" + value
    return value


def export_workbook(db, symbol, dataset) -> bytes:
    rows = annuals(db, symbol.ticker, dataset)
    catalog = db.get(Catalog, dataset.id).data
    wb = Workbook()
    wb.properties.creator = NAME
    wb.properties.title = f"{NAME} - {symbol.ticker}"
    wb.properties.subject = SLOGAN
    cover = wb.active
    cover.title = "Thông tin"
    for pair in [
        ("Lưu ý pháp lý", DISCLAIMER),
        ("Mã", symbol.ticker),
        ("Doanh nghiệp", symbol.name),
        ("Ngành", symbol.sector),
        ("Nguồn", "vn-annual-report-miner"),
        ("Phiên bản dữ liệu", dataset.id),
        ("Ngày nhập", dataset.created_at),
        ("Kỳ", "BCTC năm"),
        (
            "Lưu ý",
            "ROA/ROE theo mẫu số cuối kỳ của nguồn. Không có ngày công bố để tái tạo vintage.",
        ),
        ("Nền tảng", NAME),
        ("Slogan", SLOGAN),
    ]:
        cover.append([safe_cell(v) for v in pair])
    years = [r.year for r in rows]
    for statement, label in [
        ("balance_sheet", "Cân đối kế toán"),
        ("income_statement", "Kết quả kinh doanh"),
        ("cash_flow", "Lưu chuyển tiền tệ"),
    ]:
        ws = wb.create_sheet(label)
        ws.append(["Mã chỉ tiêu", "Tên chỉ tiêu", *years])
        for code, item in catalog["items"].items():
            if item["statement"] == statement and any(code in r.values for r in rows):
                ws.append(
                    [code, safe_cell(item["name"]), *[r.values.get(code) for r in rows]]
                )
    ws = wb.create_sheet("Tỷ số")
    ws.append(["Mã", "Tên", "Công thức", *years])
    for code, info in catalog["ratios"].items():
        if applicable_ratio(info, symbol) and any(code in r.ratios for r in rows):
            ws.append(
                [
                    code,
                    safe_cell(info["name"]),
                    safe_cell(info["formula"]),
                    *[r.ratios.get(code) for r in rows],
                ]
            )
    for sheet in wb:
        sheet.freeze_panes = "C2"
        sheet.auto_filter.ref = sheet.dimensions
        for cell in sheet[1]:
            cell.font = Font(color="FFFFFF", bold=True)
            cell.fill = PatternFill("solid", fgColor="172B42")
        sheet.column_dimensions["A"].width = 38
        sheet.column_dimensions["B"].width = 65
        for column in range(3, sheet.max_column + 1):
            from openpyxl.utils import get_column_letter

            sheet.column_dimensions[get_column_letter(column)].width = 20
    buffer = BytesIO()
    wb.save(buffer)
    return buffer.getvalue()
