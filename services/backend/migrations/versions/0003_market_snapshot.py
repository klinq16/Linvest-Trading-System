"""Persist the market heatmap outside the request path."""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"


def upgrade():
    op.create_table(
        "market_snapshots",
        sa.Column("key", sa.String(40), primary_key=True),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("fetched_at", sa.String(40), nullable=False),
    )


def downgrade():
    op.drop_table("market_snapshots")
