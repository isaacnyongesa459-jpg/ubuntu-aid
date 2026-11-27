"""Record explicit applicant consent to public story publication.

Revision ID: 6dc1a3f5b71e
Revises: 7a142ed9c051
"""
from alembic import op
import sqlalchemy as sa

revision = "6dc1a3f5b71e"
down_revision = "7a142ed9c051"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "publication_consents",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("request_id", sa.String(length=36), nullable=False),
        sa.Column("applicant_id", sa.String(length=36), nullable=False),
        sa.Column("approved", sa.Boolean(), nullable=False),
        sa.Column("policy_version", sa.String(length=40), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["applicant_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["request_id"], ["assistance_requests.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_publication_consents_request_id", "publication_consents", ["request_id"])
    op.create_index("ix_publication_consents_applicant_id", "publication_consents", ["applicant_id"])


def downgrade() -> None:
    op.drop_index("ix_publication_consents_applicant_id", table_name="publication_consents")
    op.drop_index("ix_publication_consents_request_id", table_name="publication_consents")
    op.drop_table("publication_consents")
