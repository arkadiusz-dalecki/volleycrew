"""Let organizers set a meeting limit from 2 to 14 per series or per meeting."""

import sqlalchemy as sa
from alembic import op

revision = "0016_meeting_capacity"
down_revision = "0015_multiple_matches"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("ALTER TABLE meetings DROP CONSTRAINT IF EXISTS meetings_capacity_check")
    op.create_check_constraint("meetings_valid_capacity", "meetings", "capacity BETWEEN 2 AND 14")
    op.add_column(
        "meetings",
        sa.Column("capacity_overridden", sa.Boolean(), nullable=False, server_default="false"),
    )
    op.add_column(
        "schedule_versions",
        sa.Column("capacity", sa.Integer(), nullable=False, server_default="14"),
    )
    op.create_check_constraint(
        "schedule_versions_valid_capacity", "schedule_versions", "capacity BETWEEN 2 AND 14"
    )


def downgrade():
    op.execute("UPDATE meetings SET capacity = 14")
    op.drop_constraint("schedule_versions_valid_capacity", "schedule_versions", type_="check")
    op.drop_column("schedule_versions", "capacity")
    op.drop_column("meetings", "capacity_overridden")
    op.drop_constraint("meetings_valid_capacity", "meetings", type_="check")
    op.create_check_constraint("meetings_capacity_check", "meetings", "capacity = 14")
