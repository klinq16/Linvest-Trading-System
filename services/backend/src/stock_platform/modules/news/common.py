"""Calendar windows and conservative grouping shared by API and collector."""

import re
import unicodedata
from datetime import datetime, time, timedelta
from difflib import SequenceMatcher
from zoneinfo import ZoneInfo

VN = ZoneInfo("Asia/Ho_Chi_Minh")
CATEGORIES = ("dividend", "capital", "insider", "management", "earnings", "other")


def folded(text):
    return "".join(
        c
        for c in unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
        if unicodedata.category(c) != "Mn"
    )


def category(title):
    text = folded(title)
    for key, words in [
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
    ]:
        if any(word in text for word in words):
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
