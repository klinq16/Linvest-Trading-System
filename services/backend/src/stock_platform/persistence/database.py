from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from stock_platform.core.settings import PROJECT_ROOT, settings


def make_engine(url: str):
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+psycopg://", 1)
    elif url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg://", 1)
    if url == "sqlite:///local.db":
        folder = PROJECT_ROOT / "data"
        folder.mkdir(parents=True, exist_ok=True)
        url = "sqlite:///" + (folder / "platform.sqlite3").as_posix()
    engine = create_engine(
        url,
        pool_pre_ping=True,
        hide_parameters=True,
        **(
            {"connect_args": {"check_same_thread": False}}
            if url.startswith("sqlite")
            else {}
        ),
    )
    if url.startswith("sqlite"):

        @event.listens_for(engine, "connect")
        def sqlite_settings(connection, _):
            connection.execute("PRAGMA foreign_keys=ON")
            connection.execute("PRAGMA journal_mode=WAL")

    return engine


class Base(DeclarativeBase):
    pass


engine = make_engine(settings.database_url.get_secret_value())
Session = sessionmaker(engine, expire_on_commit=False)


def get_session():
    with Session() as session:
        yield session
