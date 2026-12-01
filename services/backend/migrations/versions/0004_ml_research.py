"""Daily research prices, immutable evaluations, model registry and predictions."""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"


def upgrade():
    op.create_table(
        "ml_daily_prices",
        sa.Column("ticker", sa.String(20), primary_key=True),
        sa.Column("time", sa.String(10), primary_key=True),
        *[
            sa.Column(name, sa.Float(), nullable=False)
            for name in ("open", "high", "low", "close", "volume")
        ],
        sa.Column("source", sa.Text(), nullable=False),
        sa.Column("basis", sa.String(30), nullable=False),
        sa.Column("fetched_at", sa.String(40), nullable=False),
    )
    op.create_table(
        "ml_price_revisions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("ticker", sa.String(20), nullable=False, index=True),
        sa.Column("time", sa.String(10), nullable=False),
        sa.Column("changed_at", sa.String(40), nullable=False),
        sa.Column("previous", sa.JSON(), nullable=False),
    )
    op.create_table(
        "ml_runs",
        sa.Column("id", sa.String(40), primary_key=True),
        sa.Column("command", sa.String(20), nullable=False, index=True),
        sa.Column("started_at", sa.String(40), nullable=False),
        sa.Column("finished_at", sa.String(40)),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
    )
    op.create_table(
        "ml_models",
        sa.Column("version", sa.String(40), primary_key=True),
        sa.Column("created_at", sa.String(40), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
    )
    # At most one active model, including concurrent promotion from two workers.
    op.create_index(
        "uq_ml_active",
        "ml_models",
        ["active"],
        unique=True,
        postgresql_where=sa.text("active = true"),
        sqlite_where=sa.text("active = 1"),
    )
    op.create_table(
        "ml_predictions",
        sa.Column("ticker", sa.String(20), primary_key=True),
        sa.Column("session", sa.String(10), primary_key=True),
        sa.Column(
            "version",
            sa.String(40),
            sa.ForeignKey("ml_models.version"),
            primary_key=True,
        ),
        sa.Column("created_at", sa.String(40), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
    )


def downgrade():
    for table in (
        "ml_predictions",
        "ml_models",
        "ml_runs",
        "ml_price_revisions",
        "ml_daily_prices",
    ):
        op.drop_table(table)
