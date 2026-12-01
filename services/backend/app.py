"""Vercel ASGI entry point; the installed package lives under src/."""

import sys
from pathlib import Path

# Vercel installs dependencies without installing this src-layout project itself.
sys.path.insert(0, str(Path(__file__).resolve().parent / "src"))

from stock_platform.api.main import app

__all__ = ["app"]
