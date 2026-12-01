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
    commands.add_parser("sync-market")
    backtest = commands.add_parser('backtest',help='Market-wide rule backtests; no ML training')
    backtest_commands=backtest.add_subparsers(dest='backtest_command',required=True)
    for command in ('sync','build','daily'):
        sub=backtest_commands.add_parser(command)
        sub.add_argument('--workers',type=int,choices=range(1,9),default=4)
        sub.add_argument('--history',type=int,choices=range(300,3001),default=1200)
        sub.add_argument('--years',type=int,choices=range(1,6),default=3)
        sub.add_argument('--force',action='store_true')
    recommendations = commands.add_parser('recommendations', help='Fundamental analysis and optional AI narrative')
    rec_commands = recommendations.add_subparsers(dest='recommendations_command', required=True)
    rec_narrate = rec_commands.add_parser('narrate', help='Complete a skipped narrative or create a detailed report')
    rec_narrate.add_argument('--ticker', required=True)
    rec_narrate.add_argument('--format', choices=('short','detailed'), default='short')
    rec_narrate.add_argument('--retry-failed', action='store_true', help='Operator-only explicit new attempt of a failed detailed report')
    rec_narrate.add_argument('--revalidate-failed', action='store_true', help='Check a saved detailed draft without calling AI')
    for command in ('sync', 'build', 'daily'):
        sub = rec_commands.add_parser(command)
        sub.add_argument('--ticker')
        sub.add_argument('--limit', type=int)
        sub.add_argument('--full', action='store_true')
        sub.add_argument('--universe', help='Named universe from core/universes.json, e.g. VN30')
        sub.add_argument('--with-peers', action='store_true', help='Also collect prices of the largest same-industry peers')
    ml = commands.add_parser("ml", help="Offline research model pipeline")
    ml_commands = ml.add_subparsers(dest="ml_command", required=True)
    ml_sync = ml_commands.add_parser("sync")
    ml_sync.add_argument("--full", action="store_true")
    ml_sync.add_argument("--limit", type=int)
    ml_commands.add_parser("rules").add_argument("--ticker", help="Refresh one bank instead of all")
    for name in ("train", "predict", "daily"):
        ml_commands.add_parser(name)
    for name in ("evaluate", "promote"):
        ml_commands.add_parser(name).add_argument("version")
    news = commands.add_parser("sync-news")
    targets = news.add_mutually_exclusive_group(required=True)
    targets.add_argument("ticker", nargs="?")
    targets.add_argument("--all-banks", action="store_true")
    targets.add_argument("--all-stocks", action="store_true")
    targets.add_argument("--tickers", help="Comma separated ticker list")
    targets.add_argument("--universe", help="Named universe, e.g. VN30")
    news.add_argument(
        "--limit", type=int, help="Maximum number of tickers in the batch"
    )
    news.add_argument(
        "--workers", type=int, choices=range(1, 9), default=4, metavar="1..8"
    )
    news.add_argument("--benchmark-file", type=Path)
    news.add_argument(
        "--days", type=int, default=30, choices=range(1, 91), metavar="1..90"
    )
    news.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    if args.command == 'backtest':
        from stock_platform.modules.recommendations.market_data import sync
        from stock_platform.modules.recommendations.market import build
        from stock_platform.modules.ml.store import lock
        try:
            with lock():
                result={}
                if args.backtest_command in ('sync','daily'):
                    result['sync']=sync(args.workers,args.history,args.force)
                if args.backtest_command in ('build','daily'):
                    result['backtest']=build(args.years)
            print(json.dumps(result,ensure_ascii=True),flush=True)
            raise SystemExit(0)
        except Exception as exc:
            print(json.dumps({'status':'failed','error_type':type(exc).__name__}),flush=True)
            raise SystemExit(1) from None
    elif args.command == 'recommendations':
        from stock_platform.modules.fundamental.jobs import execute
        try:
            result = execute(args)
            print(json.dumps(result, ensure_ascii=True))
            raise SystemExit(0 if result.get('status') == 'ok' else 1)
        except Exception as exc:
            print(json.dumps({'status': 'failed', 'error_type': type(exc).__name__}), flush=True)
            raise SystemExit(1) from None
    elif args.command == "ml":
        from stock_platform.modules.ml.jobs import execute

        try:
            raise SystemExit(execute(args))
        except Exception as exc:
            # Never expose credentials through database/network exception text.
            print(json.dumps({"status": "failed", "error_type": type(exc).__name__}), flush=True)
            raise SystemExit(1) from None
    elif args.command == "sync-market":
        from stock_platform.modules.market import sync_market

        print(json.dumps(sync_market()))
    elif args.command == "init-db":
        from stock_platform.persistence import models  # noqa: F401
        from stock_platform.persistence.database import Base, engine

        if engine.dialect.name != "sqlite":
            parser.error("Use alembic upgrade head for PostgreSQL")
        Base.metadata.create_all(engine)
        print("Local SQLite schema initialized")
    elif args.command == "sync-news":
        from stock_platform.core.universe import universe_tickers
        from stock_platform.modules.news.batch import run_batch

        result = run_batch(
            args.ticker,
            args.all_banks,
            args.days,
            args.dry_run,
            all_stocks=args.all_stocks,
            tickers=args.tickers.split(",")
            if args.tickers
            else universe_tickers(args.universe)
            if args.universe
            else None,
            limit=args.limit,
            workers=args.workers,
            benchmark_file=args.benchmark_file,
        )
        raise SystemExit(0 if result else 1)
    else:
        from .import_data import import_bundle

        print(json.dumps(import_bundle(args.path, args.dry_run)))


if __name__ == "__main__":
    main()
