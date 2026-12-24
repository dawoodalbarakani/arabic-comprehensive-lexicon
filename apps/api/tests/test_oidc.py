import json
import threading
from datetime import UTC, datetime, timedelta
from http.server import BaseHTTPRequestHandler, HTTPServer
from typing import Any

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

import app.oidc as oidc
from app.oidc import OIDCAuthenticationError, OIDCConfigurationError, OIDCVerifier

ISSUER = "https://issuer.example.test/"
AUDIENCE = "acl-api"


class JWKSHandler(BaseHTTPRequestHandler):
    jwks: dict[str, Any] = {"keys": []}

    def do_GET(self):  # noqa: N802
        body = json.dumps(self.jwks).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "public, max-age=60")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_args):
        return


@pytest.fixture()
def jwks_server():
    server = HTTPServer(("127.0.0.1", 0), JWKSHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_port}/jwks"
    finally:
        server.shutdown()
        thread.join(timeout=2)
        server.server_close()


def make_key(kid: str):
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_jwk = jwt.algorithms.RSAAlgorithm.to_jwk(private_key.public_key(), as_dict=True)
    public_jwk.update({"kid": kid, "alg": "RS256", "use": "sig"})
    return private_key, public_jwk


def make_token(private_key, *, kid="key-1", issuer=ISSUER, audience=AUDIENCE, **claims):
    now = datetime.now(UTC)
    payload = {
        "sub": "principal-1",
        "iss": issuer,
        "aud": audience,
        "iat": now,
        "exp": now + timedelta(minutes=5),
        **claims,
    }
    return jwt.encode(
        payload,
        private_key,
        algorithm="RS256",
        headers={"kid": kid, "typ": "JWT"},
    )


def verifier_for(uri: str) -> OIDCVerifier:
    return OIDCVerifier(
        jwks_uri=uri,
        issuer=ISSUER,
        audience=AUDIENCE,
        clock_tolerance=0,
        allow_insecure_localhost=True,
        cooldown_seconds=0,
    )


def test_requires_secure_jwks_url_and_explicit_safe_algorithms():
    with pytest.raises(OIDCConfigurationError, match="HTTPS"):
        OIDCVerifier(jwks_uri="http://jwks.example.test/keys", issuer=ISSUER, audience=AUDIENCE)
    with pytest.raises(OIDCConfigurationError, match="allowlist"):
        OIDCVerifier(
            jwks_uri="https://jwks.example.test/keys",
            issuer=ISSUER,
            audience=AUDIENCE,
            algorithms=["none"],
        )
    with pytest.raises(OIDCConfigurationError, match="credentials"):
        OIDCVerifier(
            jwks_uri="https://user:secret@jwks.example.test/keys",
            issuer=ISSUER,
            audience=AUDIENCE,
        )


def test_verifies_signature_issuer_audience_and_expiration(jwks_server):
    private_key, jwk = make_key("key-1")
    JWKSHandler.jwks = {"keys": [jwk]}
    verifier = verifier_for(jwks_server)
    token = make_token(private_key, kid="key-1")

    claims = verifier.verify(token)
    assert claims["sub"] == "principal-1"
    assert claims["iss"] == ISSUER
    with pytest.raises(TypeError):
        claims["sub"] = "forged"

    tampered = token[:-2] + "xx"
    with pytest.raises(OIDCAuthenticationError):
        verifier.verify(tampered)

    wrong_issuer = make_token(private_key, issuer="https://attacker.example.test/")
    with pytest.raises(OIDCAuthenticationError):
        verifier.verify(wrong_issuer)

    wrong_audience = make_token(private_key, audience="other-api")
    with pytest.raises(OIDCAuthenticationError):
        verifier.verify(wrong_audience)


def test_rejects_expired_token(jwks_server):
    private_key, jwk = make_key("key-1")
    JWKSHandler.jwks = {"keys": [jwk]}
    verifier = verifier_for(jwks_server)
    token = jwt.encode(
        {"sub": "principal-1", "iss": ISSUER, "aud": AUDIENCE, "exp": 1},
        private_key,
        algorithm="RS256",
        headers={"kid": "key-1"},
    )
    with pytest.raises(OIDCAuthenticationError):
        verifier.verify(token)


def test_rejects_multiple_audiences_without_matching_azp(jwks_server):
    private_key, jwk = make_key("key-1")
    JWKSHandler.jwks = {"keys": [jwk]}
    verifier = verifier_for(jwks_server)
    token = make_token(private_key, audience=[AUDIENCE, "other-api"])
    with pytest.raises(OIDCAuthenticationError, match="authorized party"):
        verifier.verify(token)


def test_refreshes_remote_jwks_when_signing_key_rotates(jwks_server):
    first_private, first_jwk = make_key("key-1")
    JWKSHandler.jwks = {"keys": [first_jwk]}
    verifier = verifier_for(jwks_server)
    assert verifier.verify(make_token(first_private, kid="key-1"))["sub"] == "principal-1"

    second_private, second_jwk = make_key("key-2")
    JWKSHandler.jwks = {"keys": [second_jwk]}
    rotated = make_token(second_private, kid="key-2")
    assert verifier.verify(rotated)["sub"] == "principal-1"


def test_rejects_future_not_before_and_wrong_authorized_party(jwks_server):
    private_key, jwk = make_key("key-1")
    JWKSHandler.jwks = {"keys": [jwk]}
    verifier = verifier_for(jwks_server)

    future_token = make_token(
        private_key,
        nbf=datetime.now(UTC) + timedelta(minutes=5),
    )
    with pytest.raises(OIDCAuthenticationError):
        verifier.verify(future_token)

    wrong_azp = make_token(private_key, azp="another-client")
    with pytest.raises(OIDCAuthenticationError, match="authorized party"):
        verifier.verify(wrong_azp)


def test_bearer_dependency_requires_and_verifies_credentials(jwks_server, monkeypatch):
    private_key, jwk = make_key("key-1")
    JWKSHandler.jwks = {"keys": [jwk]}
    verifier = verifier_for(jwks_server)
    monkeypatch.setattr(oidc, "get_oidc_verifier", lambda: verifier)

    with pytest.raises(HTTPException) as missing:
        oidc.get_current_claims(None)
    assert missing.value.status_code == 401

    valid_token = make_token(private_key)
    claims = oidc.get_current_claims(
        HTTPAuthorizationCredentials(scheme="Bearer", credentials=valid_token)
    )
    assert claims["sub"] == "principal-1"

    with pytest.raises(HTTPException) as invalid:
        oidc.get_current_claims(
            HTTPAuthorizationCredentials(scheme="Bearer", credentials="not-a-jwt")
        )
    assert invalid.value.status_code == 401


def test_bearer_dependency_fails_closed_when_oidc_is_unconfigured(monkeypatch):
    monkeypatch.setattr(oidc, "get_oidc_verifier", lambda: None)
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials="opaque")
    with pytest.raises(HTTPException) as unavailable:
        oidc.get_current_claims(credentials)
    assert unavailable.value.status_code == 503
