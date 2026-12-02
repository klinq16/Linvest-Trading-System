import unicodedata

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from fastapi.exception_handlers import request_validation_exception_handler
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session as DbSession

from stock_platform.core.settings import settings
from stock_platform.core.brand import NAME, SLOGAN
from stock_platform.api.ssi import router as ssi_router
from stock_platform.api.reports import router as reports_router
from stock_platform.api.recommendations import router as recommendations_router
from stock_platform.api.fundamental import router as fundamental_router
from stock_platform.api.ai import router as ai_router
from stock_platform.api.backtests import router as backtests_router
from stock_platform.api.commentary import router as commentary_router
from stock_platform.integrations.ssi import ssi
from stock_platform.modules.financials.service import (
    active_dataset,
    annuals,
    applicable_ratio,
    financial_summary,
    get_symbol,
    peer_stats,
)
from stock_platform.modules.reports.excel import export_workbook
from stock_platform.persistence.database import get_session
from stock_platform.persistence.models import (
    Annual,
    Catalog,
    NewsArticle,
    NewsCoverage,
    Symbol,
)

app = FastAPI(title=f"{NAME} Research API", description=SLOGAN, version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[x.strip() for x in settings.allowed_origins.split(",")],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

# Read endpoints serve results that change once per trading day, so the Vercel
# CDN may keep them briefly; this hides serverless cold starts on repeat visits.
# Configuration, integrations, reports and anything that sets its own policy
# (for example `no-store`) are left alone.
EDGE_CACHE = "public, max-age=0, s-maxage=300, stale-while-revalidate=86400"
NO_EDGE_CACHE = ("/integrations", "/config", "/reports", "/research-commentary", "/export", "/status")


@app.middleware("http")
async def edge_cache(request, call_next):
    response = await call_next(request)
    path = request.url.path
    if (
        request.method == "GET"
        and response.status_code == 200
        and path.startswith("/api/v1/")
        and not any(part in path for part in NO_EDGE_CACHE)
        and "cache-control" not in response.headers
    ):
        response.headers["Cache-Control"] = EDGE_CACHE
        response.headers["Vary"] = "Origin"
    return response


app.include_router(ssi_router)
app.include_router(reports_router)
app.include_router(recommendations_router)
app.include_router(fundamental_router)
app.include_router(ai_router)
app.include_router(backtests_router)
app.include_router(commentary_router)


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    if request.url.path in ('/api/v1/integrations/ai/config', '/api/v1/integrations/ai/test'):
        return JSONResponse(status_code=422, content={'detail': 'Kiểm tra nhà cung cấp, tên model và API key: không có khoảng trắng/ký tự điều khiển trong key; không vừa nhập vừa xóa key.'})
    if request.url.path == "/api/v1/integrations/ssi/config":
        return JSONResponse(
            status_code=422,
            content={
                "detail": "Kiểm tra API key và secret: không để trống, không có khoảng trắng, tối đa 512 ký tự."
            },
        )
    return await request_validation_exception_handler(request, exc)


def dataset(db: DbSession = Depends(get_session)):
    result = active_dataset(db)
    if not result:
        raise HTTPException(503, "Chưa nhập dữ liệu. Chạy lệnh import bundle trước.")
    return result


def ticker_or_404(ticker, db, ds):
    symbol = get_symbol(db, ticker, ds)
    if not symbol:
        raise HTTPException(404, "Không tìm thấy mã trong bộ dữ liệu này.")
    return symbol


def fold(value: str) -> str:
    return "".join(
        c
        for c in unicodedata.normalize("NFD", value.lower().replace("đ", "d"))
        if unicodedata.category(c) != "Mn"
    )


def symbol_dict(s: Symbol):
    from stock_platform.core.universe import universe_tickers

    return {
        "vn30": s.ticker in universe_tickers("VN30"),
        "ticker": s.ticker,
        "name": s.name,
        "exchange": s.exchange,
        "sector": s.sector,
        "industry": s.industry,
        "icb4": s.icb4,
        "website": s.website,
    }


@app.get("/api/v1/universes")
def list_universes():
    """Named baskets with their review, effective date and provenance."""
    from stock_platform.core.universe import universes

    return {
        "items": [
            {"key": key, **{k: v for k, v in data.items()}, "count": len(data["tickers"])}
            for key, data in universes().items()
        ]
    }


@app.get("/api/v1/universes/{name}/summary")
def universe_summary_view(name: str, db: DbSession = Depends(get_session)):
    from stock_platform.modules.universe_summary import universe_summary

    try:
        return universe_summary(db, name)
    except ValueError as error:
        raise HTTPException(404, str(error)) from None


@app.get("/health")
def health():
    return {"status": "ok", "version": "0.1.0"}


@app.get("/ready")
def ready(db: DbSession = Depends(get_session)):
    try:
        db.execute(text("SELECT 1"))
        ds = active_dataset(db)
    except Exception:
        raise HTTPException(503, "Database/schema chưa sẵn sàng.") from None
    if not ds:
        raise HTTPException(503, "Chưa có dataset đang phục vụ.")
    return {"status": "ready", "dataset_id": ds.id}


@app.get("/api/v1/symbols")
def symbols(
    q: str = "",
    exchange: str = "",
    sector: str = "",
    universe: str = Query("", pattern="^(VN30)?$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    db: DbSession = Depends(get_session),
    ds=Depends(dataset),
):
    rows = list(
        db.scalars(
            select(Symbol).where(Symbol.dataset_id == ds.id).order_by(Symbol.ticker)
        )
    )
    query = fold(q.strip())
    if universe:
        from stock_platform.core.universe import universe_tickers

        members = set(universe_tickers(universe))
        rows = [s for s in rows if s.ticker in members]
    matches = [
        s
        for s in rows
        if (not query or query in fold(s.ticker + " " + s.name))
        and (not exchange or s.exchange == exchange)
        and (not sector or s.sector == sector)
    ]
    if query:
        popular = [
            "VCB",
            "VIC",
            "VHM",
            "VNM",
            "VPB",
            "VIB",
            "VRE",
            "FPT",
            "HPG",
            "MBB",
            "BID",
            "CTG",
            "TCB",
            "ACB",
            "SSI",
        ]

        def relevance(s):
            ticker = fold(s.ticker)
            rank = (
                0
                if ticker == query
                else 1
                if ticker.startswith(query)
                else 2
                if fold(s.name).startswith(query)
                else 3
            )
            return (
                rank,
                popular.index(s.ticker) if s.ticker in popular else len(popular),
                s.ticker,
            )

        matches.sort(key=relevance)
    start = (page - 1) * page_size
    return {
        "items": [symbol_dict(s) for s in matches[start : start + page_size]],
        "total": len(matches),
        "page": page,
        "page_size": page_size,
    }


@app.get("/api/v1/market/heatmap")
def market_heatmap(
    period: str = Query("1m", pattern="^(1d|1m|3m)$"),
    db: DbSession = Depends(get_session),
    ds=Depends(dataset),
):
    from stock_platform.modules.market import heatmap

    return heatmap(db, ds.id, period)


@app.get("/api/v1/data/status")
def status(db: DbSession = Depends(get_session)):
    ds = active_dataset(db)
    symbols = (
        db.scalar(select(func.count()).select_from(Symbol).where(Symbol.dataset_id == ds.id))
        if ds
        else 0
    )
    states = dict(
        db.execute(select(NewsCoverage.state, func.count()).group_by(NewsCoverage.state)).all()
    )
    with_news = db.scalar(select(func.count(func.distinct(NewsArticle.ticker))))
    manifest = ds.manifest if ds else None
    return {
        "ready": bool(ds),
        "symbols": symbols,
        "news": {
            "checked": sum(states.values()),
            "with_articles": with_news or 0,
            "states": states,
            "note": "Độ phủ một phần: không thấy tin không có nghĩa là doanh nghiệp không có sự kiện.",
        },
        "ambiguous_ticker_years": len((manifest or {}).get("ambiguous_ticker_years", [])),
        "dataset_id": ds.id if ds else None,
        "source": "vn-annual-report-miner",
        "imported_at": ds.created_at if ds else None,
        "manifest": manifest,
        "ssi": "connected"
        if ssi.last_success and not ssi.last_error
        else "configured_unverified"
        if settings.ssi_configured
        else "not_configured",
        "llm_required": False,
        "note": "BCTC năm; dữ liệu SSI đọc qua REST định kỳ, chưa có WebSocket. Backtest quy tắc kỹ thuật được tính ngoài web và công bố theo lượt.",
    }


@app.get("/api/v1/market/overview")
def overview(db: DbSession = Depends(get_session), ds=Depends(dataset)):
    counts = dict(
        db.execute(
            select(Symbol.exchange, func.count())
            .where(Symbol.dataset_id == ds.id)
            .group_by(Symbol.exchange)
        ).all()
    )
    sectors = db.execute(
        select(Symbol.sector, func.count())
        .where(Symbol.dataset_id == ds.id)
        .group_by(Symbol.sector)
        .order_by(func.count().desc())
    ).all()
    coverage = db.scalar(
        select(func.count(func.distinct(Annual.ticker))).where(
            Annual.dataset_id == ds.id
        )
    )
    years = db.execute(
        select(func.min(Annual.year), func.max(Annual.year)).where(
            Annual.dataset_id == ds.id
        )
    ).one()
    return {
        "symbols": sum(counts.values()),
        "exchanges": counts,
        "financial_coverage": coverage,
        "years": list(years),
        "sectors": [{"name": name, "count": count} for name, count in sectors],
        "imported_at": ds.created_at,
        "market_data": {
            "state": "connected"
            if ssi.last_success and not ssi.last_error
            else "configured_unverified"
            if ssi.configured
            else "not_connected",
            "note": "SSI REST tại /api/v1/market/ssi và lịch sử ngày tại /indices/VNINDEX/prices. Không phải WebSocket từng tick.",
        },
    }


@app.get("/api/v1/sectors")
def sectors(db: DbSession = Depends(get_session), ds=Depends(dataset)):
    result = []
    for name, count in db.execute(
        select(Symbol.sector, func.count())
        .where(Symbol.dataset_id == ds.id)
        .group_by(Symbol.sector)
        .order_by(func.count().desc())
    ):
        result.append({"name": name, "count": count})
    return {
        "items": result,
        "basis": "Danh mục ICB từ arminer; chưa phải hiệu suất giá ngành.",
    }


@app.get("/api/v1/sectors/overview")
def sectors_overview(db: DbSession = Depends(get_session), ds=Depends(dataset)):
    from stock_platform.modules.sectors import overview as sector_overview

    return sector_overview(db, ds)


@app.get("/api/v1/sectors/detail")
def sector_detail(
    slug: str = Query(..., pattern="^[a-z0-9-]{1,80}$"),
    db: DbSession = Depends(get_session),
    ds=Depends(dataset),
):
    from stock_platform.modules.sectors import detail

    result = detail(db, ds, slug)
    if result is None:
        raise HTTPException(404, "Không tìm thấy ngành.")
    return result


@app.get("/api/v1/stocks/{ticker}/overview")
def stock(ticker: str, db: DbSession = Depends(get_session), ds=Depends(dataset)):
    symbol = ticker_or_404(ticker, db, ds)
    rows = annuals(db, symbol.ticker, ds)
    return {
        "profile": symbol_dict(symbol),
        "series": financial_summary(rows),
        "years": [r.year for r in rows],
        "source": "vn-annual-report-miner",
        "dataset_id": ds.id,
        "imported_at": ds.created_at,
        "notes": ds.manifest.get("notes", []),
        "price": None,
    }


@app.get("/api/v1/stocks/{ticker}/financials")
def financials(
    ticker: str,
    statement: str = Query(
        "income_statement", pattern="^(income_statement|balance_sheet|cash_flow)$"
    ),
    db: DbSession = Depends(get_session),
    ds=Depends(dataset),
):
    symbol = ticker_or_404(ticker, db, ds)
    rows = annuals(db, symbol.ticker, ds)
    catalog = db.get(Catalog, ds.id).data["items"]
    items = [
        {
            "code": code,
            "name": info["name"],
            "values": {str(r.year): r.values.get(code) for r in rows},
        }
        for code, info in catalog.items()
        if info["statement"] == statement and any(code in r.values for r in rows)
    ]
    return {
        "years": [r.year for r in rows],
        "items": items,
        "unit": "Giá trị gốc từ nguồn. Chỉ tiêu tiền thường là VND; EPS là VND/cp, không chia đồng loạt mọi dòng cho tỷ.",
    }


@app.get("/api/v1/stocks/{ticker}/ratios")
def ratios(ticker: str, db: DbSession = Depends(get_session), ds=Depends(dataset)):
    symbol = ticker_or_404(ticker, db, ds)
    rows = annuals(db, symbol.ticker, ds)
    catalog = db.get(Catalog, ds.id).data["ratios"]
    return {
        "years": [r.year for r in rows],
        "items": [
            {"code": k, **info, "values": {str(r.year): r.ratios.get(k) for r in rows}}
            for k, info in catalog.items()
            if applicable_ratio(info, symbol) and any(k in r.ratios for r in rows)
        ],
        "note": "Kết quả theo catalog arminer, chưa kiểm chứng tính áp dụng của mọi tỷ số. Xem công thức trước khi so sánh.",
    }


@app.get("/api/v1/stocks/{ticker}/peers")
def peers(
    ticker: str,
    year: int | None = None,
    db: DbSession = Depends(get_session),
    ds=Depends(dataset),
):
    symbol = ticker_or_404(ticker, db, ds)
    rows = annuals(db, symbol.ticker, ds)
    if not rows:
        return {"year": None, "count": 0, "metrics": [], "note": "Mã này chưa có BCTC."}
    return peer_stats(db, symbol, ds, year or rows[-1].year)


@app.get("/api/v1/stocks/{ticker}/peer-table")
def peer_table_view(ticker: str, db: DbSession = Depends(get_session), ds=Depends(dataset)):
    from stock_platform.modules.financials.service import peer_table
    from stock_platform.persistence.models import MarketSnapshot

    symbol = ticker_or_404(ticker, db, ds)
    snap = db.get(MarketSnapshot, "heatmap")
    rows = snap.payload.get("rows", []) if snap and snap.payload.get("dataset_id") == ds.id else []
    return peer_table(db, symbol, ds, rows)


@app.get("/api/v1/stocks/{ticker}/news")
def news(
    ticker: str,
    days: int = Query(30, ge=1, le=90),
    page: int = Query(1, ge=1),
    category: str = Query(
        "",
        # One category or a comma-separated list (event timeline).
        pattern="^((legal|dividend|capital|insider|management|earnings|business|other)(,(legal|dividend|capital|insider|management|earnings|business|other))*)?$",
    ),
    q: str = Query("", max_length=200),
    db: DbSession = Depends(get_session),
    ds=Depends(dataset),
):
    from stock_platform.modules.news.service import news_payload

    symbol = ticker_or_404(ticker, db, ds)
    return news_payload(db, symbol.ticker, days, page, category, q.strip())


@app.get("/api/v1/stocks/{ticker}/export.xlsx")
def excel(ticker: str, db: DbSession = Depends(get_session), ds=Depends(dataset)):
    symbol = ticker_or_404(ticker, db, ds)
    data = export_workbook(db, symbol, ds)
    return Response(
        data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="{symbol.ticker}_financials.xlsx"',
            "Cache-Control": "no-store",
        },
    )
