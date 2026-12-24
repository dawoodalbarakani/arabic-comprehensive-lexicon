from collections.abc import Iterator

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.identity import (
    TrustedRequestContext,
    get_tenant_context,
    is_trusted_context,
    require_permission,
    resolve_effective_permissions,
)
from app.models import (
    MembershipRole,
    Principal,
    RoleDefinition,
    RolePermission,
    Tenant,
    TenantMembership,
)

ISSUER = "https://identity.example.test/"
SUBJECT = "user-123"
PRINCIPAL_ID = f"oidc:{ISSUER}:{SUBJECT}"
CLAIMS = {"iss": ISSUER, "sub": SUBJECT, "aud": "acl-api", "exp": 2_000_000_000}


@pytest.fixture()
def db() -> Iterator[Session]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    session = factory()

    tenant_a = Tenant(id="tenant-a", slug="tenant-a", name="Tenant A")
    tenant_b = Tenant(id="tenant-b", slug="tenant-b", name="Tenant B")
    principal = Principal(id=PRINCIPAL_ID, issuer=ISSUER, subject=SUBJECT)
    role_a = RoleDefinition(id="role-a", tenant_id="tenant-a", code="editor", name="Editor")
    role_b = RoleDefinition(id="role-b", tenant_id="tenant-b", code="admin", name="Admin")
    session.add_all([tenant_a, tenant_b, principal, role_a, role_b])
    session.flush()
    session.add_all(
        [
            TenantMembership(tenant_id="tenant-a", principal_id=PRINCIPAL_ID, status="active"),
            TenantMembership(tenant_id="tenant-b", principal_id=PRINCIPAL_ID, status="active"),
            MembershipRole(tenant_id="tenant-a", principal_id=PRINCIPAL_ID, role_id="role-a"),
            MembershipRole(tenant_id="tenant-b", principal_id=PRINCIPAL_ID, role_id="role-b"),
            RolePermission(tenant_id="tenant-a", role_id="role-a", permission_code="entry.read"),
            RolePermission(tenant_id="tenant-a", role_id="role-a", permission_code="entry.edit"),
            RolePermission(tenant_id="tenant-b", role_id="role-b", permission_code="tenant.admin"),
        ]
    )
    session.commit()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(engine)
        engine.dispose()


def test_context_uses_verified_issuer_and_subject_and_resolves_permissions(db: Session):
    context = get_tenant_context(tenant_id="tenant-a", claims=CLAIMS, db=db)

    assert context.principal_id == PRINCIPAL_ID
    assert context.tenant_id == "tenant-a"
    assert is_trusted_context(context)
    assert resolve_effective_permissions(db, context) == ("entry.edit", "entry.read")
    assert "tenant.admin" not in resolve_effective_permissions(db, context)


def test_inactive_membership_is_denied(db: Session):
    membership = db.get(TenantMembership, ("tenant-a", PRINCIPAL_ID))
    assert membership is not None
    membership.status = "inactive"
    db.commit()

    with pytest.raises(HTTPException) as error:
        get_tenant_context(tenant_id="tenant-a", claims=CLAIMS, db=db)
    assert error.value.status_code == 403


def test_tenant_selector_does_not_grant_cross_tenant_access(db: Session):
    with pytest.raises(HTTPException) as error:
        get_tenant_context(
            tenant_id="tenant-not-a-member",
            claims=CLAIMS,
            db=db,
        )
    assert error.value.status_code == 403


def test_client_claimed_principal_and_roles_are_not_used(db: Session):
    claims_with_spoofed_authority = {
        **CLAIMS,
        "principal_id": "attacker",
        "tenant_id": "tenant-b",
        "roles": ["super_admin"],
        "permissions": ["*"],
    }
    context = get_tenant_context(
        tenant_id="tenant-a",
        claims=claims_with_spoofed_authority,
        db=db,
    )
    assert context.principal_id == PRINCIPAL_ID
    assert resolve_effective_permissions(db, context) == ("entry.edit", "entry.read")


def test_untrusted_context_cannot_resolve_permissions(db: Session):
    untrusted = TrustedRequestContext(
        principal_id=PRINCIPAL_ID,
        tenant_id="tenant-a",
        issuer=ISSUER,
        subject=SUBJECT,
    )
    assert not is_trusted_context(untrusted)
    with pytest.raises(HTTPException) as error:
        resolve_effective_permissions(db, untrusted)
    assert error.value.status_code == 403


def test_permission_dependency_checks_tenant_scoped_permission(db: Session):
    context = get_tenant_context(tenant_id="tenant-a", claims=CLAIMS, db=db)
    assert require_permission("entry.edit")(context=context, db=db) is context
    with pytest.raises(HTTPException) as error:
        require_permission("tenant.admin")(context=context, db=db)
    assert error.value.status_code == 403


def test_missing_verified_identity_claims_are_denied(db: Session):
    with pytest.raises(HTTPException) as error:
        get_tenant_context(
            tenant_id="tenant-a",
            claims={"iss": ISSUER},
            db=db,
        )
    assert error.value.status_code == 401


def test_inactive_tenant_or_principal_is_denied(db: Session):
    tenant = db.get(Tenant, "tenant-a")
    assert tenant is not None
    tenant.status = "inactive"
    db.commit()
    with pytest.raises(HTTPException) as tenant_error:
        get_tenant_context(tenant_id="tenant-a", claims=CLAIMS, db=db)
    assert tenant_error.value.status_code == 403

    tenant.status = "active"
    principal = db.get(Principal, PRINCIPAL_ID)
    assert principal is not None
    principal.status = "inactive"
    db.commit()
    with pytest.raises(HTTPException) as principal_error:
        get_tenant_context(tenant_id="tenant-a", claims=CLAIMS, db=db)
    assert principal_error.value.status_code == 403


def test_inactive_role_contributes_no_permissions(db: Session):
    context = get_tenant_context(tenant_id="tenant-a", claims=CLAIMS, db=db)
    role = db.get(RoleDefinition, "role-a")
    assert role is not None
    role.status = "inactive"
    db.commit()
    assert resolve_effective_permissions(db, context) == ()
