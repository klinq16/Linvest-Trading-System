"""Calendar windows and conservative grouping shared by API and collector."""

import re
import unicodedata
from datetime import datetime, time, timedelta
from difflib import SequenceMatcher
from zoneinfo import ZoneInfo

VN = ZoneInfo("Asia/Ho_Chi_Minh")
CATEGORIES = (
    "legal",
    "dividend",
    "capital",
    "insider",
    "management",
    "earnings",
    "business",
    "other",
)


def folded(text):
    return "".join(
        c
        for c in unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
        if unicodedata.category(c) != "Mn"
    )


# Tickers that are also ordinary Vietnamese words once diacritics are dropped or
# that read as proper names ("Nam", "Tan"). A bare match is not evidence for them.
AMBIGUOUS_TICKERS = frozenset(
    """AAA ACE ALL AMP ANT BAC BAN BAO BEN BIG CAN CAP CAT CEO CON DAT DAN DIG
    DOC DUC GAS HAI HOA HOT LAM LOC LONG MAI MAY MIG NAM NET NHA ONE PAN PET
    SAM SAO SEA SON STAR TAN TAM THU TIN TOP TRA VAN VIN VIP VUA""".split()
)
CONTEXT_WORDS = (
    "co phieu",
    "ma chung khoan",
    "hose",
    "hnx",
    "upcom",
    "ctcp",
    "cong ty co phan",
    "nha dau tu",
    "co dong",
)
_LEGAL_PREFIXES = (
    "tong cong ty co phan",
    "cong ty co phan",
    "cong ty tnhh",
    "tong cong ty",
    "ngan hang tmcp",
    "ngan hang thuong mai co phan",
    "tap doan",
    "cong ty",
    "ctcp",
)


def short_name(name):
    """Distinctive part of a legal company name, or "" when it is too generic."""
    text = re.sub(r"[^a-z0-9 ]+", " ", folded(name or ""))
    text = " ".join(text.split())
    for prefix in _LEGAL_PREFIXES:
        if text.startswith(prefix + " "):
            text = text[len(prefix) + 1 :]
            break
    return text if len(text.split()) >= 2 else ""


def mentions_stock(text, ticker, name=""):
    """True when raw (accented) text plausibly refers to this listed company.

    Tickers must appear in upper case as a separate token (letters with
    diacritics count as word characters). Ambiguous tickers additionally need the
    company name or a market-context phrase, so "hai doanh nghiệp" never matches HAI.
    """
    ticker = ticker.upper()
    plain = folded(text or "")
    alias = short_name(name)
    named = bool(alias) and re.search(r"(?<!\w)" + re.escape(alias) + r"(?!\w)", plain)
    if named:
        return True
    if not re.search(r"(?<!\w)" + re.escape(ticker) + r"(?!\w)", text or ""):
        return False
    if ticker in AMBIGUOUS_TICKERS:
        return any(word in plain for word in CONTEXT_WORDS)
    return True


def category(title):
    text = folded(title)
    for key, words in [
        # Legal/regulatory risk first: it matters most to a beginner.
        (
            "legal",
            (
                "xu phat",
                "vi pham",
                "khoi to",
                "dieu tra",
                "truy thu",
                "canh bao",
                "kiem soat",
                "dinh chi",
                "huy niem yet",
                "tam ngung giao dich",
            ),
        ),
        ("dividend", ("co tuc",)),
        ("capital", ("tang von", "phat hanh")),
        (
            "insider",
            (
                "giao dich co phieu",
                "nguoi noi bo",
                "co dong",
                "dang ky mua",
                "dang ky ban",
            ),
        ),
        ("management", ("bo nhiem", "mien nhiem", "nhan su", "nghi huu")),
        ("earnings", ("loi nhuan", "lai ", "ket qua kinh doanh", "bao cao tai chinh")),
        (
            "business",
            ("hop dong", "trung thau", "du an", "khanh thanh", "ky ket", "mo rong"),
        ),
    ]:
        # Whole words only: "khỏi top" must not match "khởi tố" once accents drop.
        if any(
            re.search(r"(?<!\w)" + re.escape(word.strip()) + r"(?!\w)", text)
            for word in words
        ):
            return key
    return "other"


def timestamp(value):
    value = (
        datetime.fromisoformat(str(value)) if not isinstance(value, datetime) else value
    )
    if value.tzinfo is None:
        raise ValueError("Publication timestamp needs timezone")
    return value.astimezone(VN)


def window(days=30, now=None):
    now = (now or datetime.now(VN)).astimezone(VN)
    start = datetime.combine(now.date() - timedelta(days=days - 1), time.min, VN)
    return start, now


def select_news(items, symbol, days=30, now=None):
    start, end = window(days, now)
    selected = []
    for item in items:
        try:
            published = timestamp(item["published_at"])
            if item.get("symbol", symbol) == symbol and start <= published <= end:
                selected.append(
                    {
                        **item,
                        "published_at": published.isoformat(),
                        "category": item.get("category") or category(item["title"]),
                    }
                )
        except (KeyError, ValueError, TypeError):
            continue
    return sorted(selected, key=lambda item: item["published_at"], reverse=True)


def group_news(items):
    groups = []
    for item in items:
        title = folded(item["title"])
        numbers = re.findall(r"\d+(?:[.,/]\d+)*", title)
        for group in groups:
            first = group["articles"][0]
            if (
                item["category"] == first["category"]
                and abs(
                    (
                        timestamp(item["published_at"])
                        - timestamp(first["published_at"])
                    ).total_seconds()
                )
                <= 3 * 86400
                and numbers == re.findall(r"\d+(?:[.,/]\d+)*", folded(first["title"]))
                and SequenceMatcher(None, title, folded(first["title"])).ratio() >= 0.9
            ):
                group["articles"].append(item)
                break
        else:
            groups.append({**item, "articles": [item]})
    return groups
