"""Vendored formula configuration; independent of invest-system at runtime."""

import json
from functools import lru_cache
from pathlib import Path

CONFIG_DIR = Path(__file__).parent


class FormulaSettings:
    def __init__(self, raw):
        self.raw = raw

    def get(self, key, default=None):
        value = self.raw
        for part in key.split("."):
            if not isinstance(value, dict) or part not in value:
                return default
            value = value[part]
        return value


@lru_cache
def get_settings():
    return FormulaSettings(
        json.loads((CONFIG_DIR / "settings.json").read_text(encoding="utf-8"))
    )
