from app.database import build_engine


def test_sqlite_database_url_is_supported():
    engine = build_engine("sqlite://")
    assert engine.dialect.name == "sqlite"
    engine.dispose()


def test_postgresql_database_url_uses_psycopg_driver():
    engine = build_engine("postgresql://acl:secret@localhost:5432/acl")
    assert engine.dialect.name == "postgresql"
    assert engine.dialect.driver == "psycopg"
    engine.dispose()
