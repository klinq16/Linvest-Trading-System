"""Initial immutable financial-store schema."""

from alembic import op
import sqlalchemy as sa

revision = "0001"
down_revision = None


def upgrade():
    op.create_table(
        "datasets",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("created_at", sa.String(40), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("manifest", sa.JSON(), nullable=False),
    )
    op.create_table(
        "catalogs",
        sa.Column(
            "dataset_id", sa.String(64), sa.ForeignKey("datasets.id"), primary_key=True
        ),
        sa.Column("data", sa.JSON(), nullable=False),
    )
    op.create_table(
        "symbols",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "dataset_id", sa.String(64), sa.ForeignKey("datasets.id"), nullable=False
        ),
        sa.Column("ticker", sa.String(20), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("exchange", sa.String(20), nullable=False),
        sa.Column("sector", sa.Text(), nullable=False),
        sa.Column("industry", sa.Text(), nullable=False),
        sa.Column("icb4", sa.Text(), nullable=False),
        sa.Column("website", sa.Text(), nullable=False),
        sa.UniqueConstraint("dataset_id", "ticker"),
    )
    op.create_index("ix_symbols_dataset_id", "symbols", ["dataset_id"])
    op.create_index("ix_symbols_ticker", "symbols", ["ticker"])
    op.create_table(
        "annuals",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "dataset_id", sa.String(64), sa.ForeignKey("datasets.id"), nullable=False
        ),
        sa.Column("ticker", sa.String(20), nullable=False),
        sa.Column("year", sa.Integer(), nullable=False),
        sa.Column("values", sa.JSON(), nullable=False),
        sa.Column("ratios", sa.JSON(), nullable=False),
        sa.UniqueConstraint("dataset_id", "ticker", "year"),
    )
    op.create_index("ix_annuals_dataset_id", "annuals", ["dataset_id"])
    op.create_index("ix_annuals_ticker", "annuals", ["ticker"])
    op.create_table(
        "news_articles",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("ticker", sa.String(20), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("url", sa.Text(), nullable=False),
        sa.Column("source", sa.Text(), nullable=False),
        sa.Column("published_at", sa.String(40), nullable=False),
        sa.Column("fetched_at", sa.String(40), nullable=False),
    )
    op.create_index("ix_news_articles_ticker", "news_articles", ["ticker"])
    op.create_index("ix_news_articles_published_at", "news_articles", ["published_at"])
    op.create_table(
        "news_coverage",
        sa.Column("ticker", sa.String(20), primary_key=True),
        sa.Column("state", sa.String(20), nullable=False),
        sa.Column("checked_at", sa.String(40), nullable=False),
        sa.Column("note", sa.Text(), nullable=False),
    )


def downgrade():
    for name in [
        "news_coverage",
        "news_articles",
        "annuals",
        "symbols",
        "catalogs",
        "datasets",
    ]:
        op.drop_table(name)
