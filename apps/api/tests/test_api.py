def test_healthcheck(client):
    response = client.get("/healthz")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_search_returns_only_public_published_entries(client):
    response = client.get("/v1/search", params={"q": "بصيرة"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["count"] == 1
    assert payload["items"][0]["public_id"] == "acl-test-001"


def test_private_and_draft_entries_are_not_publicly_searchable(client):
    for query in ("سر", "مسودة"):
        response = client.get("/v1/search", params={"q": query})
        assert response.status_code == 200
        assert response.json()["count"] == 0


def test_public_entry_detail_includes_senses(client):
    response = client.get("/v1/entries/acl-test-001")
    assert response.status_code == 200
    assert response.json()["senses"][0]["definition"] == "قوة الإدراك والفطنة."


def test_private_entry_detail_is_hidden(client):
    response = client.get("/v1/entries/acl-private-001")
    assert response.status_code == 404


def test_tenant_owned_public_entry_is_not_exposed_globally(client):
    response = client.get("/v1/search", params={"q": "مؤسسة"})
    assert response.status_code == 200
    assert response.json()["count"] == 0
    detail = client.get("/v1/entries/acl-tenant-001")
    assert detail.status_code == 404


def test_search_rejects_queries_that_normalize_to_empty(client):
    for query in ("   ", "َُِ", "ـ"):
        response = client.get("/v1/search", params={"q": query})
        assert response.status_code == 422
        assert response.json()["detail"] == "Search query must contain searchable characters"


def test_search_treats_like_wildcards_as_literal_characters(client):
    for query in ("%", "_", "ب%", "ب_"):
        response = client.get("/v1/search", params={"q": query})
        assert response.status_code == 200
        assert response.json()["count"] == 0
