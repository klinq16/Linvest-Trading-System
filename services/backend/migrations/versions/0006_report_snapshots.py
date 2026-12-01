"""Persist report snapshots and PDF cache across serverless instances."""

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"


def upgrade():
    op.create_table(
        "report_snapshots",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("expires_at", sa.String(40), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("pdf", sa.LargeBinary(), nullable=True),
    )
    op.create_index(
        "ix_report_snapshots_expires_at", "report_snapshots", ["expires_at"]
    )


def downgrade():
    op.drop_table("report_snapshots")
