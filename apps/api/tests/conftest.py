import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.models import LexicalEntry, Sense, Tenant


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(engine)
    with TestingSession() as session:
        tenant = Tenant(slug="test-tenant", name="Test Tenant")
        session.add(tenant)
        session.flush()
        public = LexicalEntry(
            public_id="acl-test-001",
            lemma="بَصِيرَة",
            normalized_lemma="بصيرة",
            status="published",
            visibility="public",
            tenant_id=None,
            payload={},
        )
        private = LexicalEntry(
            public_id="acl-private-001",
            lemma="سر",
            normalized_lemma="سر",
            status="published",
            visibility="private",
            tenant_id=None,
            payload={},
        )
        tenant_public = LexicalEntry(
            public_id="acl-tenant-001",
            lemma="مؤسسة",
            normalized_lemma="مؤسسة",
            status="published",
            visibility="public",
            tenant_id=tenant.id,
            payload={},
        )
        draft = LexicalEntry(
            public_id="acl-draft-001",
            lemma="مسودة",
            normalized_lemma="مسودة",
            status="candidate",
            visibility="public",
            tenant_id=None,
            payload={},
        )
        public.senses.append(Sense(position=1, definition="قوة الإدراك والفطنة.", payload={}))
        session.add_all([public, private, draft, tenant_public])
        session.commit()

    def override_get_db():
        with TestingSession() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)
    engine.dispose()
