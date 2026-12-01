"""Versioned detailed commentary and shared generation budget."""

import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"


def upgrade():
    op.create_table(
        "research_commentaries",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column(
            "analysis_id",
            sa.String(32),
            sa.ForeignKey("research_analyses.id"),
            nullable=False,
        ),
        sa.Column("generation_key", sa.String(64), nullable=False, unique=True),
        sa.Column("created_at", sa.String(40), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
    )
    op.create_index(
        "ix_research_commentaries_analysis_id", "research_commentaries", ["analysis_id"]
    )
    op.create_index(
        "ix_research_commentaries_created_at", "research_commentaries", ["created_at"]
    )
    op.create_table(
        "research_daily_budgets",
        sa.Column("day", sa.String(10), primary_key=True),
        sa.Column("used", sa.Integer(), nullable=False),
    )


def downgrade():
    op.drop_table("research_daily_budgets")
    op.drop_table("research_commentaries")
