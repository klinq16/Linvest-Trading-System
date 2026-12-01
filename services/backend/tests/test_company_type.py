from types import SimpleNamespace

from stock_platform.modules.financials.service import company_type


def sym(ticker, sector="", industry="", icb4=""):
    return SimpleNamespace(ticker=ticker, sector=sector, industry=industry, icb4=icb4)


def test_construction_is_not_real_estate():
    assert company_type(sym("XYZ", "Công nghiệp", "Xây dựng và Vật liệu", "Xây dựng")) == "non_financial"


def test_financial_services_icb_is_securities_like_fundamental_layer():
    assert company_type(sym("ABC", "Tài chính", "Dịch vụ tài chính", "Dịch vụ tài chính")) == "securities"


def test_curated_lists_take_precedence():
    assert company_type(sym("VCB", "Chưa phân loại", "Chưa phân loại", "Chưa phân loại")) == "bank"
    assert company_type(sym("VHM")) == "real_estate"


def test_keywords_without_diacritics():
    assert company_type(sym("QQQ", "ngan hang")) == "bank"
    assert company_type(sym("RRR", "Bảo hiểm")) == "insurance"
    assert company_type(sym("SSS", "Bất động sản")) == "real_estate"
