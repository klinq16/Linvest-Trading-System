"""Company news descriptions, classification and sync evidence."""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade():
    op.add_column(
        "news_articles",
        sa.Column("summary", sa.Text(), nullable=False, server_default=""),
    )
    op.add_column(
        "news_articles",
        sa.Column("category", sa.String(20), nullable=False, server_default="other"),
    )
    op.add_column(
        "news_coverage", sa.Column("last_success_at", sa.String(40), nullable=True)
    )
    op.create_table(
        "news_sync_runs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("ticker", sa.String(20), nullable=False),
        sa.Column("started_at", sa.String(40), nullable=False),
        sa.Column("finished_at", sa.String(40), nullable=True),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("added", sa.Integer(), nullable=False),
        sa.Column("updated", sa.Integer(), nullable=False),
        sa.Column("skipped", sa.Integer(), nullable=False),
        sa.Column("error_type", sa.String(80), nullable=True),
    )
    op.create_index("ix_news_sync_runs_ticker", "news_sync_runs", ["ticker"])
    op.create_index("ix_news_recent", "news_articles", ["ticker", "published_at"])


def downgrade():
    op.drop_index("ix_news_recent", table_name="news_articles")
    op.drop_table("news_sync_runs")
    op.drop_column("news_coverage", "last_success_at")
    op.drop_column("news_articles", "category")
    op.drop_column("news_articles", "summary")
