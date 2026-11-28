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
    news.add_argument("ticker")
    args = parser.parse_args()
    if args.command == "init-db":
        from stock_platform.persistence.database import Base, engine
        from stock_platform.persistence import models  # noqa: F401

        if engine.dialect.name != "sqlite":
            parser.error("Use alembic upgrade head for PostgreSQL")
        Base.metadata.create_all(engine)
        print("Local SQLite schema initialized")
    elif args.command == "sync-news":
        from stock_platform.modules.news.ingest import sync_news

        print(json.dumps(sync_news(args.ticker)))
    else:
        from .import_data import import_bundle

        print(json.dumps(import_bundle(args.path, args.dry_run)))


if __name__ == "__main__":
    main()
