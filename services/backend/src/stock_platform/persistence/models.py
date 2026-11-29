from sqlalchemy import (
    JSON,
    Boolean,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


class Dataset(Base):
    __tablename__ = "datasets"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    created_at: Mapped[str] = mapped_column(String(40))
    active: Mapped[bool] = mapped_column(Boolean, default=False)
    manifest: Mapped[dict] = mapped_column(JSON)


class Symbol(Base):
    __tablename__ = "symbols"
    __table_args__ = (UniqueConstraint("dataset_id", "ticker"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    dataset_id: Mapped[str] = mapped_column(ForeignKey("datasets.id"), index=True)
    ticker: Mapped[str] = mapped_column(String(20), index=True)
    name: Mapped[str] = mapped_column(Text)
    exchange: Mapped[str] = mapped_column(String(20))
    sector: Mapped[str] = mapped_column(Text)
    industry: Mapped[str] = mapped_column(Text)
    icb4: Mapped[str] = mapped_column(Text)
    website: Mapped[str] = mapped_column(Text, default="")


class Annual(Base):
    __tablename__ = "annuals"
    __table_args__ = (UniqueConstraint("dataset_id", "ticker", "year"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    dataset_id: Mapped[str] = mapped_column(ForeignKey("datasets.id"), index=True)
    ticker: Mapped[str] = mapped_column(String(20), index=True)
    year: Mapped[int] = mapped_column(Integer)
    values: Mapped[dict] = mapped_column(JSON)
    ratios: Mapped[dict] = mapped_column(JSON)


class Catalog(Base):
    __tablename__ = "catalogs"
    dataset_id: Mapped[str] = mapped_column(ForeignKey("datasets.id"), primary_key=True)
    data: Mapped[dict] = mapped_column(JSON)


class NewsArticle(Base):
    __tablename__ = "news_articles"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    ticker: Mapped[str] = mapped_column(String(20), index=True)
    title: Mapped[str] = mapped_column(Text)
    url: Mapped[str] = mapped_column(Text)
    source: Mapped[str] = mapped_column(Text)
    published_at: Mapped[str] = mapped_column(String(40), index=True)
    fetched_at: Mapped[str] = mapped_column(String(40))
    summary: Mapped[str] = mapped_column(Text, default="")
    category: Mapped[str] = mapped_column(String(20), default="other")


class MarketSnapshot(Base):
    __tablename__ = "market_snapshots"
    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    payload: Mapped[dict] = mapped_column(JSON)
    fetched_at: Mapped[str] = mapped_column(String(40))


class NewsCoverage(Base):
    __tablename__ = "news_coverage"
    ticker: Mapped[str] = mapped_column(String(20), primary_key=True)
    state: Mapped[str] = mapped_column(String(20))
    checked_at: Mapped[str] = mapped_column(String(40))
    note: Mapped[str] = mapped_column(Text)
    last_success_at: Mapped[str | None] = mapped_column(String(40), nullable=True)


class NewsSyncRun(Base):
    __tablename__ = "news_sync_runs"
    id: Mapped[int] = mapped_column(primary_key=True)
    ticker: Mapped[str] = mapped_column(String(20), index=True)
    started_at: Mapped[str] = mapped_column(String(40))
    finished_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    status: Mapped[str] = mapped_column(String(20))
    added: Mapped[int] = mapped_column(Integer, default=0)
    updated: Mapped[int] = mapped_column(Integer, default=0)
    skipped: Mapped[int] = mapped_column(Integer, default=0)
    error_type: Mapped[str | None] = mapped_column(String(80), nullable=True)
