"""Seed Ubuntu Aid's public assistance categories.

Revision ID: 7a142ed9c051
Revises: 3530558cf517
"""
from alembic import op
import sqlalchemy as sa

revision = "7a142ed9c051"
down_revision = "3530558cf517"
branch_labels = None
depends_on = None

CATEGORY_ROWS = [
    ("00000000-0000-4000-8000-000000000001", "Education"),
    ("00000000-0000-4000-8000-000000000002", "Medical assistance"),
    ("00000000-0000-4000-8000-000000000003", "Food and basic needs"),
    ("00000000-0000-4000-8000-000000000004", "Rent and accommodation"),
    ("00000000-0000-4000-8000-000000000005", "Family emergencies"),
    ("00000000-0000-4000-8000-000000000006", "Disability support"),
    ("00000000-0000-4000-8000-000000000007", "Business recovery"),
    ("00000000-0000-4000-8000-000000000008", "Funeral assistance"),
    ("00000000-0000-4000-8000-000000000009", "Other emergencies"),
]


def upgrade() -> None:
    categories = sa.table(
        "categories",
        sa.column("id", sa.String(36)),
        sa.column("name", sa.String(80)),
        sa.column("is_active", sa.Boolean()),
    )
    op.bulk_insert(categories, [{"id": category_id, "name": name, "is_active": True} for category_id, name in CATEGORY_ROWS])


def downgrade() -> None:
    categories = sa.table("categories", sa.column("id", sa.String(36)))
    op.execute(categories.delete().where(categories.c.id.in_([category_id for category_id, _ in CATEGORY_ROWS])))
