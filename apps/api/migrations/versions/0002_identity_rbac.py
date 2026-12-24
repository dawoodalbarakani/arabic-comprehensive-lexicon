"""Add OIDC principals, tenant memberships, and tenant-scoped RBAC."""

import sqlalchemy as sa
from alembic import op

revision = "0002_identity_rbac"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "tenants",
        sa.Column("status", sa.String(32), nullable=False, server_default="active"),
    )
    op.create_index("ix_tenants_status", "tenants", ["status"])

    op.create_table(
        "principals",
        sa.Column("id", sa.String(1024), primary_key=True),
        sa.Column("issuer", sa.String(500), nullable=False),
        sa.Column("subject", sa.String(255), nullable=False),
        sa.Column("status", sa.String(32), nullable=False, server_default="active"),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.UniqueConstraint("issuer", "subject", name="uq_principals_issuer_subject"),
    )
    op.create_index("ix_principals_status", "principals", ["status"])

    op.create_table(
        "tenant_memberships",
        sa.Column(
            "tenant_id",
            sa.String(36),
            sa.ForeignKey("tenants.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "principal_id",
            sa.String(1024),
            sa.ForeignKey("principals.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("status", sa.String(32), nullable=False, server_default="active"),
    )
    op.create_index("ix_tenant_memberships_principal_id", "tenant_memberships", ["principal_id"])
    op.create_index("ix_tenant_memberships_status", "tenant_memberships", ["status"])

    op.create_table(
        "role_definitions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "tenant_id",
            sa.String(36),
            sa.ForeignKey("tenants.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("code", sa.String(100), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("status", sa.String(32), nullable=False, server_default="active"),
        sa.UniqueConstraint("tenant_id", "code", name="uq_role_definitions_tenant_code"),
        sa.UniqueConstraint("tenant_id", "id", name="uq_role_definitions_tenant_id_id"),
    )
    op.create_index("ix_role_definitions_tenant_id", "role_definitions", ["tenant_id"])
    op.create_index("ix_role_definitions_status", "role_definitions", ["status"])

    op.create_table(
        "membership_roles",
        sa.Column("tenant_id", sa.String(36), primary_key=True),
        sa.Column("principal_id", sa.String(1024), primary_key=True),
        sa.Column("role_id", sa.String(36), primary_key=True),
        sa.ForeignKeyConstraint(
            ["tenant_id", "principal_id"],
            ["tenant_memberships.tenant_id", "tenant_memberships.principal_id"],
            name="fk_membership_roles_tenant_membership",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["tenant_id", "role_id"],
            ["role_definitions.tenant_id", "role_definitions.id"],
            name="fk_membership_roles_tenant_role",
            ondelete="CASCADE",
        ),
    )
    op.create_index("ix_membership_roles_principal_id", "membership_roles", ["principal_id"])

    op.create_table(
        "role_permissions",
        sa.Column("tenant_id", sa.String(36), primary_key=True),
        sa.Column("role_id", sa.String(36), primary_key=True),
        sa.Column("permission_code", sa.String(150), primary_key=True),
        sa.ForeignKeyConstraint(
            ["tenant_id", "role_id"],
            ["role_definitions.tenant_id", "role_definitions.id"],
            name="fk_role_permissions_tenant_role",
            ondelete="CASCADE",
        ),
    )
    op.create_index("ix_role_permissions_permission_code", "role_permissions", ["permission_code"])


def downgrade() -> None:
    op.drop_index("ix_role_permissions_permission_code", table_name="role_permissions")
    op.drop_table("role_permissions")
    op.drop_index("ix_membership_roles_principal_id", table_name="membership_roles")
    op.drop_table("membership_roles")
    op.drop_index("ix_role_definitions_status", table_name="role_definitions")
    op.drop_index("ix_role_definitions_tenant_id", table_name="role_definitions")
    op.drop_table("role_definitions")
    op.drop_index("ix_tenant_memberships_status", table_name="tenant_memberships")
    op.drop_index("ix_tenant_memberships_principal_id", table_name="tenant_memberships")
    op.drop_table("tenant_memberships")
    op.drop_index("ix_principals_status", table_name="principals")
    op.drop_table("principals")
    op.drop_index("ix_tenants_status", table_name="tenants")
    op.drop_column("tenants", "status")
