from __future__ import annotations

import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    MembershipRole,
    Principal,
    RoleDefinition,
    RolePermission,
    Tenant,
    TenantMembership,
)
from app.oidc import get_current_claims

_TRUSTED_CONTEXT_MARKER = object()
_PERMISSION_CODE = re.compile(r"^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$")


@dataclass(frozen=True, slots=True)
class TrustedRequestContext:
    principal_id: str
    tenant_id: str
    issuer: str
    subject: str
    scopes: tuple[str, ...] = ()
    _marker: object | None = field(default=None, repr=False, compare=False)


def is_trusted_context(value: object) -> bool:
    return isinstance(value, TrustedRequestContext) and value._marker is _TRUSTED_CONTEXT_MARKER


def get_tenant_context(
    tenant_id: str = Header(..., alias="X-Tenant-ID"),
    claims: Mapping[str, Any] = Depends(get_current_claims),
    db: Session = Depends(get_db),
) -> TrustedRequestContext:
    """Resolve a verified OIDC subject to an active tenant membership.

    X-Tenant-ID is only a tenant selector. It never establishes authority;
    active tenant, principal, and membership records must all exist in the DB.
    """
    issuer = claims.get("iss")
    subject = claims.get("sub")
    if not isinstance(issuer, str) or not issuer.strip():
        raise HTTPException(status_code=401, detail="Verified issuer claim is missing")
    if not isinstance(subject, str) or not subject.strip():
        raise HTTPException(status_code=401, detail="Verified subject claim is missing")

    principal_id = f"oidc:{issuer}:{subject}"
    membership = db.execute(
        select(TenantMembership)
        .join(Tenant, Tenant.id == TenantMembership.tenant_id)
        .join(Principal, Principal.id == TenantMembership.principal_id)
        .where(
            Tenant.id == tenant_id,
            Tenant.status == "active",
            Principal.id == principal_id,
            Principal.status == "active",
            TenantMembership.status == "active",
        )
    ).scalar_one_or_none()
    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Active tenant membership required",
        )

    scope_claim = claims.get("scope", "")
    if isinstance(scope_claim, str):
        scopes = tuple(part for part in scope_claim.split() if part)
    elif isinstance(scope_claim, (list, tuple)):
        scopes = tuple(str(part) for part in scope_claim if isinstance(part, str) and part)
    else:
        scopes = ()

    return TrustedRequestContext(
        principal_id=principal_id,
        tenant_id=tenant_id,
        issuer=issuer,
        subject=subject,
        scopes=scopes,
        _marker=_TRUSTED_CONTEXT_MARKER,
    )


def resolve_effective_permissions(
    db: Session,
    context: TrustedRequestContext,
) -> tuple[str, ...]:
    if not is_trusted_context(context):
        raise HTTPException(status_code=403, detail="Verified ACL request context required")

    statement = (
        select(RolePermission.permission_code)
        .join(
            MembershipRole,
            (MembershipRole.tenant_id == RolePermission.tenant_id)
            & (MembershipRole.role_id == RolePermission.role_id),
        )
        .join(
            TenantMembership,
            (TenantMembership.tenant_id == MembershipRole.tenant_id)
            & (TenantMembership.principal_id == MembershipRole.principal_id),
        )
        .join(
            RoleDefinition,
            (RoleDefinition.tenant_id == MembershipRole.tenant_id)
            & (RoleDefinition.id == MembershipRole.role_id),
        )
        .join(Tenant, Tenant.id == TenantMembership.tenant_id)
        .join(Principal, Principal.id == TenantMembership.principal_id)
        .where(
            Tenant.id == context.tenant_id,
            Tenant.status == "active",
            Principal.id == context.principal_id,
            Principal.status == "active",
            TenantMembership.status == "active",
            RoleDefinition.status == "active",
        )
        .distinct()
        .order_by(RolePermission.permission_code)
    )
    return tuple(db.scalars(statement).all())


def require_permission(permission_code: str):
    if not isinstance(permission_code, str) or not _PERMISSION_CODE.fullmatch(permission_code):
        raise ValueError("permission code is invalid")

    def dependency(
        context: TrustedRequestContext = Depends(get_tenant_context),
        db: Session = Depends(get_db),
    ) -> TrustedRequestContext:
        if permission_code not in resolve_effective_permissions(db, context):
            raise HTTPException(status_code=403, detail="Permission denied")
        return context

    return dependency
