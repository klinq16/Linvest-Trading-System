"""Named stock universes (e.g. VN30) maintained as data, not code.

The constituent list lives in universes.json with its source and effective date,
so a beginner-facing page can always say which basket and which review it uses.
"""

import json
from functools import lru_cache
from pathlib import Path

PATH = Path(__file__).with_name("universes.json")


@lru_cache
def universes() -> dict:
    return json.loads(PATH.read_text(encoding="utf-8"))


def universe(name: str) -> dict:
    data = universes().get(name.upper())
    if data is None:
        raise ValueError(f"Unknown universe {name}")
    return data


def universe_tickers(name: str) -> list[str]:
    return list(universe(name)["tickers"])


def with_peers(symbols, members, market_caps, per_group=12) -> list[str]:
    """Members plus the largest same-type, same-industry peers.

    The fundamental valuation compares a stock with liquid peers of the same
    company type in the same ICB group and needs at least five of them; without
    their prices it falls back to the company's own history. ``market_caps``
    maps ticker -> market cap from the latest market snapshot.
    """
    from stock_platform.modules.financials.service import company_type

    by_ticker = {s.ticker: s for s in symbols}
    chosen = [t for t in members if t in by_ticker]
    seen = set(chosen)
    for ticker in list(chosen):
        own = by_ticker[ticker]
        kind = company_type(own)
        for attr in ("icb4", "industry"):
            value = getattr(own, attr)
            if not value or value == "Chưa phân loại":
                continue
            group = [
                s.ticker
                for s in symbols
                if getattr(s, attr) == value
                and company_type(s) == kind
                and market_caps.get(s.ticker)
            ]
            group.sort(key=lambda t: market_caps[t], reverse=True)
            for peer in group[:per_group]:
                if peer not in seen:
                    seen.add(peer)
                    chosen.append(peer)
    return chosen
