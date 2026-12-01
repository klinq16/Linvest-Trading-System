from types import SimpleNamespace

from stock_platform.core.universe import universe, universe_tickers, with_peers


def sym(ticker, icb4, industry="Ngân hàng", sector="Tài chính"):
    return SimpleNamespace(ticker=ticker, icb4=icb4, industry=industry, sector=sector)


def test_vn30_file_has_30_unique_tickers_and_provenance():
    data = universe("vn30")
    tickers = universe_tickers("VN30")
    assert len(tickers) == len(set(tickers)) == 30
    assert {"MCH", "TCX"} <= set(tickers) and not {"TPB", "PLX"} & set(tickers)
    assert data["effective_from"] and data["source"] and data["verified"] is False


def test_with_peers_adds_largest_same_type_peers_only():
    symbols = [
        sym("VCB", "Ngân hàng"),
        sym("AAA", "Ngân hàng"),
        sym("BBB", "Ngân hàng"),
        sym("CCC", "Ngân hàng"),
        sym("XYZ", "Xây dựng", "Xây dựng và Vật liệu", "Công nghiệp"),
    ]
    caps = {"VCB": 500, "AAA": 300, "BBB": 100, "CCC": None, "XYZ": 900}
    out = with_peers(symbols, ["VCB", "MISSING"], caps, per_group=2)
    # Members first; peers ordered by market cap; no cap -> skipped; other type excluded.
    assert out == ["VCB", "AAA"]
    assert with_peers(symbols, ["VCB"], caps, per_group=5) == ["VCB", "AAA", "BBB"]
