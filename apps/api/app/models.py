from datetime import datetime
from uuid import uuid4

from sqlalchemy import (
    JSON,
    Column,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def new_id() -> str:
    return str(uuid4())


class Tenant(Base):
    __tablename__ = "tenants"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    slug: Mapped[str] = mapped_column(String(100), unique=True)
    name: Mapped[str] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(
        String(32), default="active", server_default="active", index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class LexicalEntry(Base):
    __tablename__ = "lexical_entries"
    __table_args__ = (
        Index("ix_entry_visibility_status", "visibility", "status"),
        Index("ix_entry_normalized_lemma", "normalized_lemma"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    public_id: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    tenant_id: Mapped[str | None] = mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"), nullable=True, index=True
    )
    lemma: Mapped[str] = mapped_column(String(500), index=True)
    normalized_lemma: Mapped[str] = mapped_column(String(500))
    status: Mapped[str] = mapped_column(String(40), default="candidate", index=True)
    visibility: Mapped[str] = mapped_column(String(30), default="private", index=True)
    version: Mapped[int] = mapped_column(Integer, default=1)
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    senses: Mapped[list["Sense"]] = relationship(
        back_populates="entry", cascade="all, delete-orphan", order_by="Sense.position"
    )


class Sense(Base):
    __tablename__ = "senses"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    entry_id: Mapped[str] = mapped_column(
        ForeignKey("lexical_entries.id", ondelete="CASCADE"), index=True
    )
    position: Mapped[int] = mapped_column(Integer, default=1)
    definition: Mapped[str] = mapped_column(Text)
    domain: Mapped[str | None] = mapped_column(String(120), nullable=True)
    payload: Mapped[dict] = mapped_column(JSON, default=dict)

    entry: Mapped[LexicalEntry] = relationship(back_populates="senses")


class Source(Base):
    __tablename__ = "sources"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    tenant_id: Mapped[str | None] = mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"), nullable=True, index=True
    )
    title: Mapped[str] = mapped_column(String(500))
    citation: Mapped[str | None] = mapped_column(Text, nullable=True)
    rights_status: Mapped[str] = mapped_column(String(40), default="unknown")
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class EditorialEvent(Base):
    __tablename__ = "editorial_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    tenant_id: Mapped[str | None] = mapped_column(
        ForeignKey("tenants.id", ondelete="CASCADE"), nullable=True, index=True
    )
    entry_id: Mapped[str | None] = mapped_column(
        ForeignKey("lexical_entries.id", ondelete="SET NULL"), nullable=True, index=True
    )
    actor_subject: Mapped[str] = mapped_column(String(255))
    event_type: Mapped[str] = mapped_column(String(80), index=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    previous_version: Mapped[int | None] = mapped_column(Integer, nullable=True)
    new_version: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Principal(Base):
    __tablename__ = "principals"
    __table_args__ = (
        UniqueConstraint("issuer", "subject", name="uq_principals_issuer_subject"),
        Index("ix_principals_status", "status"),
    )

    id = Column(String(1024), primary_key=True)
    issuer = Column(String(500), nullable=False)
    subject = Column(String(255), nullable=False)
    status = Column(String(32), nullable=False, default="active", server_default="active")
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())


class TenantMembership(Base):
    __tablename__ = "tenant_memberships"
    __table_args__ = (
        Index("ix_tenant_memberships_principal_id", "principal_id"),
        Index("ix_tenant_memberships_status", "status"),
    )

    tenant_id = Column(String(36), ForeignKey("tenants.id", ondelete="CASCADE"), primary_key=True)
    principal_id = Column(
        String(1024), ForeignKey("principals.id", ondelete="CASCADE"), primary_key=True
    )
    status = Column(String(32), nullable=False, default="active", server_default="active")


class RoleDefinition(Base):
    __tablename__ = "role_definitions"
    __table_args__ = (
        UniqueConstraint("tenant_id", "code", name="uq_role_definitions_tenant_code"),
        UniqueConstraint("tenant_id", "id", name="uq_role_definitions_tenant_id_id"),
        Index("ix_role_definitions_tenant_id", "tenant_id"),
        Index("ix_role_definitions_status", "status"),
    )

    id = Column(String(36), primary_key=True, default=new_id)
    tenant_id = Column(String(36), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False)
    code = Column(String(100), nullable=False)
    name = Column(String(200), nullable=False)
    status = Column(String(32), nullable=False, default="active", server_default="active")


class MembershipRole(Base):
    __tablename__ = "membership_roles"
    __table_args__ = (
        Index("ix_membership_roles_principal_id", "principal_id"),
        ForeignKeyConstraint(
            ["tenant_id", "principal_id"],
            ["tenant_memberships.tenant_id", "tenant_memberships.principal_id"],
            name="fk_membership_roles_tenant_membership",
            ondelete="CASCADE",
        ),
        ForeignKeyConstraint(
            ["tenant_id", "role_id"],
            ["role_definitions.tenant_id", "role_definitions.id"],
            name="fk_membership_roles_tenant_role",
            ondelete="CASCADE",
        ),
    )

    tenant_id = Column(String(36), primary_key=True)
    principal_id = Column(String(1024), primary_key=True)
    role_id = Column(String(36), primary_key=True)


class RolePermission(Base):
    __tablename__ = "role_permissions"
    __table_args__ = (
        Index("ix_role_permissions_permission_code", "permission_code"),
        ForeignKeyConstraint(
            ["tenant_id", "role_id"],
            ["role_definitions.tenant_id", "role_definitions.id"],
            name="fk_role_permissions_tenant_role",
            ondelete="CASCADE",
        ),
    )

    tenant_id = Column(String(36), primary_key=True)
    role_id = Column(String(36), primary_key=True)
    permission_code = Column(String(150), primary_key=True)
