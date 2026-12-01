"""Quarterly statements and reproducible fundamental recommendations."""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"


def upgrade():
    op.create_table(
        "financial_quarters",
        sa.Column(
            "dataset_id", sa.String(64), sa.ForeignKey("datasets.id"), primary_key=True
        ),
        sa.Column("ticker", sa.String(20), primary_key=True),
        sa.Column("year", sa.Integer(), primary_key=True),
        sa.Column("quarter", sa.Integer(), primary_key=True),
        sa.Column("fetched_at", sa.String(40), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
    )
    op.create_table(
        "research_analyses",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column(
            "dataset_id", sa.String(64), sa.ForeignKey("datasets.id"), nullable=False
        ),
        sa.Column("ticker", sa.String(20), nullable=False),
        sa.Column("created_at", sa.String(40), nullable=False),
        sa.Column("version", sa.String(80), nullable=False),
        sa.Column("input_hash", sa.String(64), nullable=False),
        sa.Column("inputs", sa.JSON(), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("narrative", sa.JSON(), nullable=False),
        sa.UniqueConstraint("dataset_id", "ticker", "input_hash"),
    )
    for key in ("dataset_id", "ticker", "created_at"):
        op.create_index("ix_research_analyses_" + key, "research_analyses", [key])


def downgrade():
    op.drop_table("research_analyses")
    op.drop_table("financial_quarters")
