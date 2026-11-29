"""Keep independent lineup and result history for each match at a meeting."""

import sqlalchemy as sa
from alembic import op

revision = "0015_multiple_matches"
down_revision = "0014_settlements"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "meetings", sa.Column("completed_matches", sa.Integer(), nullable=False, server_default="0")
    )
    op.add_column("meetings", sa.Column("next_match_status", sa.String(24)))
    op.create_check_constraint(
        "meetings_valid_match_progress",
        "meetings",
        "completed_matches >= 0 AND (next_match_status IS NULL OR "
        "(status = 'completed' AND completed_matches > 0 AND "
        "next_match_status IN ('attendance_checked', 'teams_confirmed')))",
    )
    op.execute(
        "UPDATE meetings SET completed_matches = 1 WHERE id IN "
        "(SELECT meeting_id FROM result_revisions WHERE active)"
    )
    for table in ("result_revisions", "result_mutations"):
        op.add_column(
            table, sa.Column("match_number", sa.Integer(), nullable=False, server_default="1")
        )
    op.create_check_constraint(
        "result_match_number_positive", "result_revisions", "match_number > 0"
    )
    op.drop_index("ix_active_result", table_name="result_revisions")
    op.drop_constraint(
        "result_revisions_meeting_id_revision_key", "result_revisions", type_="unique"
    )
    op.create_unique_constraint(
        "result_match_revision", "result_revisions", ["meeting_id", "match_number", "revision"]
    )
    op.create_index(
        "ix_active_result",
        "result_revisions",
        ["meeting_id", "match_number"],
        unique=True,
        postgresql_where=sa.text("active"),
    )
    _rating_keys(upgrade=True)


def _rating_keys(upgrade):
    for table in ("rating_entries", "rating_calculations"):
        key = ["result_id" if upgrade else "meeting_id"]
        if table == "rating_entries":
            key.append("player_id")
        op.drop_constraint(f"{table}_pkey", table, type_="primary")
        op.create_primary_key(f"{table}_pkey", table, key)


def downgrade():
    if op.get_bind().scalar(
        sa.text(
            "SELECT EXISTS (SELECT 1 FROM meetings "
            "WHERE completed_matches > 1 OR next_match_status IS NOT NULL)"
        )
    ):
        raise RuntimeError("Multiple matches exist: restore a matching backup to downgrade")
    _rating_keys(upgrade=False)
    op.drop_index("ix_active_result", table_name="result_revisions")
    op.drop_constraint("result_match_revision", "result_revisions", type_="unique")
    op.drop_constraint("result_match_number_positive", "result_revisions", type_="check")
    op.create_unique_constraint(
        "result_revisions_meeting_id_revision_key", "result_revisions", ["meeting_id", "revision"]
    )
    op.create_index(
        "ix_active_result",
        "result_revisions",
        ["meeting_id"],
        unique=True,
        postgresql_where=sa.text("active"),
    )
    op.drop_column("result_mutations", "match_number")
    op.drop_column("result_revisions", "match_number")
    op.drop_constraint("meetings_valid_match_progress", "meetings", type_="check")
    op.drop_column("meetings", "next_match_status")
    op.drop_column("meetings", "completed_matches")
