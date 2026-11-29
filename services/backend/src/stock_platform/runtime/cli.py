import argparse
import json
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description="Linvest data commands")
    commands = parser.add_subparsers(dest="command", required=True)
    imp = commands.add_parser("import")
    imp.add_argument("path", type=Path)
    imp.add_argument("--dry-run", action="store_true")
    commands.add_parser("init-db")
    news = commands.add_parser("sync-news")
    targets = news.add_mutually_exclusive_group(required=True)
    targets.add_argument("ticker", nargs="?")
    targets.add_argument("--all-banks", action="store_true")
    news.add_argument("--days", type=int, default=30, choices=range(1, 91), metavar="1..90")
    news.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    if args.command == "init-db":
        from stock_platform.persistence import models  # noqa: F401
        from stock_platform.persistence.database import Base, engine

        if engine.dialect.name != "sqlite":
            parser.error("Use alembic upgrade head for PostgreSQL")
        Base.metadata.create_all(engine)
        print("Local SQLite schema initialized")
    elif args.command == "sync-news":

        from stock_platform.modules.news.batch import run_batch
        result = run_batch(args.ticker, args.all_banks, args.days, args.dry_run)
        raise SystemExit(0 if result else 1)
    else:
        from .import_data import import_bundle

        print(json.dumps(import_bundle(args.path, args.dry_run)))


if __name__ == "__main__":
    main()
