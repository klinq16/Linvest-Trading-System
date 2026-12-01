from __future__ import annotations

import numpy as np
import pandas as pd


def _clean_multiples(frame: pd.DataFrame) -> pd.DataFrame:
    """Chi ma du thanh khoan; loai P/E <= 0 hoac > 100, P/B <= 0 hoac > 20."""
    f = frame[frame["liquidity_flag"].fillna(False).astype(bool)].copy()
    f.loc[~f["pe"].between(0, 100, inclusive="right"), "pe"] = np.nan
    f.loc[~f["pb"].between(0, 20, inclusive="right"), "pb"] = np.nan
    if "ev_ebitda" in f.columns:
        f.loc[~f["ev_ebitda"].between(0, 50, inclusive="right"), "ev_ebitda"] = np.nan
    return f


def sector_score_universe(stats: dict, macro_impact: float | None) -> dict:
    """Diem nganh 0-100 = dong luc gia (3T, 1N so VN-Index) 40% + ROE trung vi 30%
    + tac dong vi mo theo loai DN 30%. Thanh phan nao thieu thi chuan hoa lai trong so."""
    parts = []
    m3, m12 = stats.get("ret_3m_vs_index"), stats.get("ret_1y_vs_index")
    mom = [v for v in (m3, m12) if v is not None]
    if mom:
        parts.append(("momentum", float(np.clip(50 + np.mean(mom) * 200, 0, 100)), 0.4))
    roe = (stats.get("roe") or {}).get("median")
    if roe is not None:
        parts.append(("roe", float(np.clip(50 + (roe - 0.12) * 400, 0, 100)), 0.3))
    if macro_impact is not None:
        parts.append(("macro", float(macro_impact), 0.3))
    if not parts:
        return {"score": None, "components": {}}
    tw = sum(w for *_, w in parts)
    return {
        "score": float(sum(v * w for _, v, w in parts) / tw),
        "components": {k: v for k, v, _ in parts},
    }


def universe_quantiles(peers: pd.DataFrame) -> dict:
    """{"pe": (p25, p50, p75), ...} tren nhom peers (du thanh khoan, da loai ngoai lai)
    -> dau vao analysis/valuation.py (cung dinh dang SectorResult.quantiles)."""
    liquid = _clean_multiples(peers)
    out = {}
    for k in ("pe", "pb", "ev_ebitda", "roe", "net_margin", "ni_growth"):
        if k not in liquid.columns:
            continue
        s = pd.to_numeric(liquid[k], errors="coerce").dropna()
        if len(s) >= 3:
            out[k] = tuple(float(s.quantile(q)) for q in (0.25, 0.5, 0.75))
    return out


def valuation_comparison(
    peers: pd.DataFrame, symbol: str, target_market_cap: float | None
) -> tuple[dict, dict]:
    """Return comparison multiples for liquid ICB peers and their selection audit.

    Prefer same-node peers with at least 10% of target capitalization. If too few
    exist, widen the cap threshold progressively, then use the ten largest peers.
    The target itself is excluded from peer aggregates.
    """
    all_liquid = peers[
        peers.get("liquidity_flag", False).fillna(False).astype(bool)
    ].copy()
    all_liquid["market_cap"] = pd.to_numeric(
        all_liquid.get("market_cap"), errors="coerce"
    )
    all_liquid = all_liquid[all_liquid["market_cap"] > 0].sort_values(
        "market_cap", ascending=False
    )
    liquid = all_liquid[all_liquid["symbol"].astype(str).str.upper() != symbol.upper()]
    selected = pd.DataFrame()
    threshold_used = None
    if target_market_cap and target_market_cap > 0:
        for fraction in (0.10, 0.05, 0.01, 0.0):
            candidate = liquid[liquid["market_cap"] >= target_market_cap * fraction]
            if len(candidate) >= 2:
                selected, threshold_used = candidate.head(10), fraction
                break
    if selected.empty:
        selected = liquid.head(10)
        threshold_used = None

    out: dict[str, tuple[float, float, float]] = {}
    aggregates: dict[str, float | None] = {}
    for key, denominator in (("pe", "net_income_parent"), ("pb", "equity_parent")):
        if denominator not in selected:
            continue
        den = pd.to_numeric(selected[denominator], errors="coerce")
        if key == "pe" and "ni_ttm" in selected:
            ttm = pd.to_numeric(selected["ni_ttm"], errors="coerce")
            den = ttm.where(ttm > 0, den)
        cap = pd.to_numeric(selected["market_cap"], errors="coerce")
        valid = (den > 0) & (cap > 0)
        multiples = (
            (cap[valid] / den[valid]).replace([np.inf, -np.inf], np.nan).dropna()
        )
        if key == "pe":
            multiples = multiples[multiples < 60]
        else:
            multiples = multiples[multiples <= 20]
        if len(multiples) >= 2:
            out[key] = tuple(float(multiples.quantile(q)) for q in (0.25, 0.50, 0.75))
            if key == "pb":
                out["pb_p90"] = float(multiples.quantile(0.90))
        agg_valid = (den > 0) & (cap > 0)
        if key == "pe":
            # A gross P/E is not meaningful when loss-making peers dominate NI.
            agg_valid &= den.notna()
        if agg_valid.any() and den[agg_valid].sum() > 0:
            aggregates[key] = float(cap[agg_valid].sum() / den[agg_valid].sum())
        else:
            aggregates[key] = None

    cap_cut = (
        float(all_liquid["market_cap"].quantile(0.90)) if len(all_liquid) else None
    )
    is_top_decile = bool(target_market_cap and cap_cut and target_market_cap >= cap_cut)
    audit = {
        "peer_symbols": selected["symbol"].astype(str).tolist(),
        "peer_count": len(selected),
        "liquid_peer_count": len(liquid),
        "cap_threshold": threshold_used,
        "target_top_decile": is_top_decile,
        "gross_multiples": aggregates,
        "source": "trung vị nhóm so sánh thanh khoản; loại chính mã mục tiêu",
    }
    return out, audit
