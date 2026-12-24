"""Initial ACL platform schema."""

import sqlalchemy as sa
from alembic import op

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "tenants",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("slug", sa.String(100), nullable=False, unique=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_table(
        "lexical_entries",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("public_id", sa.String(100), nullable=False),
        sa.Column("tenant_id", sa.String(36), sa.ForeignKey("tenants.id", ondelete="CASCADE")),
        sa.Column("lemma", sa.String(500), nullable=False),
        sa.Column("normalized_lemma", sa.String(500), nullable=False),
        sa.Column("status", sa.String(40), nullable=False, server_default="candidate"),
        sa.Column("visibility", sa.String(30), nullable=False, server_default="private"),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_lexical_entries_public_id", "lexical_entries", ["public_id"], unique=True)
    op.create_index("ix_lexical_entries_tenant_id", "lexical_entries", ["tenant_id"])
    op.create_index("ix_entry_visibility_status", "lexical_entries", ["visibility", "status"])
    op.create_index("ix_entry_normalized_lemma", "lexical_entries", ["normalized_lemma"])
    op.create_index("ix_lexical_entries_lemma", "lexical_entries", ["lemma"])
    op.create_index("ix_lexical_entries_status", "lexical_entries", ["status"])
    op.create_index("ix_lexical_entries_visibility", "lexical_entries", ["visibility"])
    op.create_table(
        "senses",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "entry_id",
            sa.String(36),
            sa.ForeignKey("lexical_entries.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("position", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("definition", sa.Text(), nullable=False),
        sa.Column("domain", sa.String(120)),
        sa.Column("payload", sa.JSON(), nullable=False),
    )
    op.create_index("ix_senses_entry_id", "senses", ["entry_id"])
    op.create_table(
        "sources",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("tenant_id", sa.String(36), sa.ForeignKey("tenants.id", ondelete="CASCADE")),
        sa.Column("title", sa.String(500), nullable=False),
        sa.Column("citation", sa.Text()),
        sa.Column("rights_status", sa.String(40), nullable=False, server_default="unknown"),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_sources_tenant_id", "sources", ["tenant_id"])
    op.create_table(
        "editorial_events",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("tenant_id", sa.String(36), sa.ForeignKey("tenants.id", ondelete="CASCADE")),
        sa.Column(
            "entry_id", sa.String(36), sa.ForeignKey("lexical_entries.id", ondelete="SET NULL")
        ),
        sa.Column("actor_subject", sa.String(255), nullable=False),
        sa.Column("event_type", sa.String(80), nullable=False),
        sa.Column("note", sa.Text()),
        sa.Column("previous_version", sa.Integer()),
        sa.Column("new_version", sa.Integer()),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_editorial_events_tenant_id", "editorial_events", ["tenant_id"])
    op.create_index("ix_editorial_events_entry_id", "editorial_events", ["entry_id"])
    op.create_index("ix_editorial_events_event_type", "editorial_events", ["event_type"])


def downgrade() -> None:
    for name in [
        "ix_editorial_events_event_type",
        "ix_editorial_events_entry_id",
        "ix_editorial_events_tenant_id",
    ]:
        op.drop_index(name, table_name="editorial_events")
    op.drop_table("editorial_events")
    op.drop_index("ix_sources_tenant_id", table_name="sources")
    op.drop_table("sources")
    op.drop_index("ix_senses_entry_id", table_name="senses")
    op.drop_table("senses")
    for name in [
        "ix_lexical_entries_visibility",
        "ix_lexical_entries_status",
        "ix_lexical_entries_lemma",
        "ix_entry_normalized_lemma",
        "ix_entry_visibility_status",
        "ix_lexical_entries_tenant_id",
        "ix_lexical_entries_public_id",
    ]:
        op.drop_index(name, table_name="lexical_entries")
    op.drop_table("lexical_entries")
    op.drop_table("tenants")
