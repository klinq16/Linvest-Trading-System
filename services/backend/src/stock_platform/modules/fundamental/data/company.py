import json
from functools import lru_cache

from ..config import CONFIG_DIR


@lru_cache
def sector_config():
    return json.loads((CONFIG_DIR / "sector_map.json").read_text(encoding="utf-8"))
