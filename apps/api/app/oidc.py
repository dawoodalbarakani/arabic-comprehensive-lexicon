from __future__ import annotations

from collections.abc import Mapping
from functools import lru_cache
from types import MappingProxyType
from typing import Any
from urllib.parse import urlparse

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError, PyJWKClient

from app.config import get_settings

_ALLOWED_ALGORITHMS = {"RS256", "RS384", "RS512", "ES256", "ES384", "EdDSA"}
_bearer = HTTPBearer(auto_error=False, scheme_name="OIDC access token")


class OIDCConfigurationError(ValueError):
    """Raised when trusted OIDC server configuration is incomplete or unsafe."""


class OIDCAuthenticationError(ValueError):
    """Raised when a bearer token cannot be cryptographically verified."""


def validate_jwks_uri(value: str, *, allow_insecure_localhost: bool = False) -> str:
    parsed = urlparse(value)
    local_hosts = {"localhost", "127.0.0.1", "::1"}
    local = (parsed.hostname or "").lower() in local_hosts
    if not parsed.hostname or not (
        parsed.scheme == "https" or (allow_insecure_localhost and local and parsed.scheme == "http")
    ):
        raise OIDCConfigurationError("OIDC JWKS URI must use HTTPS")
    if parsed.username or parsed.password or parsed.fragment:
        raise OIDCConfigurationError("OIDC JWKS URI must not contain credentials or fragments")
    return value


class OIDCVerifier:
    """Verify OIDC JWT access tokens against a trusted, cached remote JWKS."""

    def __init__(
        self,
        *,
        jwks_uri: str,
        issuer: str,
        audience: str,
        algorithms: list[str] | tuple[str, ...] = ("RS256",),
        clock_tolerance: int = 5,
        timeout: int = 5,
        cache_seconds: int = 600,
        cooldown_seconds: int = 30,
        allow_insecure_localhost: bool = False,
    ) -> None:
        if not issuer or not issuer.strip():
            raise OIDCConfigurationError("OIDC issuer is required")
        if not audience or not audience.strip():
            raise OIDCConfigurationError("OIDC audience is required")
        if not algorithms or any(item not in _ALLOWED_ALGORITHMS for item in algorithms):
            raise OIDCConfigurationError("OIDC algorithms must be an explicit safe allowlist")
        if clock_tolerance < 0 or timeout < 1 or cache_seconds < 1 or cooldown_seconds < 0:
            raise OIDCConfigurationError("OIDC timing settings are invalid")
        validate_jwks_uri(jwks_uri, allow_insecure_localhost=allow_insecure_localhost)

        self.issuer = issuer
        self.audience = audience
        self.algorithms = tuple(algorithms)
        self.clock_tolerance = clock_tolerance
        self._jwks = PyJWKClient(
            jwks_uri,
            cache_jwk_set=True,
            lifespan=cache_seconds,
            timeout=timeout,
            cooldown_duration=cooldown_seconds,
        )

    def verify(self, token: str) -> Mapping[str, Any]:
        if not token or not token.strip():
            raise OIDCAuthenticationError("Bearer token is required")
        try:
            signing_key = self._jwks.get_signing_key_from_jwt(token)
            claims = jwt.decode(
                token,
                signing_key.key,
                algorithms=list(self.algorithms),
                issuer=self.issuer,
                audience=self.audience,
                leeway=self.clock_tolerance,
                options={"require": ["exp", "iss", "aud", "sub"]},
            )
        except (InvalidTokenError, jwt.PyJWKClientError, jwt.PyJWKSetError, ValueError) as exc:
            raise OIDCAuthenticationError("Bearer token could not be verified") from exc

        subject = claims.get("sub")
        if not isinstance(subject, str) or not subject.strip():
            raise OIDCAuthenticationError("OIDC subject is missing")
        authorized_party = claims.get("azp")
        audiences = claims.get("aud")
        if (
            isinstance(audiences, list) and len(audiences) > 1 and authorized_party != self.audience
        ) or (authorized_party is not None and authorized_party != self.audience):
            raise OIDCAuthenticationError("OIDC authorized party mismatch")
        return MappingProxyType(dict(claims))


@lru_cache(maxsize=1)
def get_oidc_verifier() -> OIDCVerifier | None:
    settings = get_settings()
    configured = (settings.oidc_issuer, settings.oidc_audience, settings.oidc_jwks_uri)
    if not any(configured):
        return None
    if not all(configured):
        raise OIDCConfigurationError(
            "OIDC issuer, audience, and JWKS URI must be configured together"
        )
    return OIDCVerifier(
        jwks_uri=settings.oidc_jwks_uri or "",
        issuer=settings.oidc_issuer or "",
        audience=settings.oidc_audience or "",
        algorithms=settings.oidc_algorithm_list,
        clock_tolerance=settings.oidc_clock_tolerance,
        timeout=settings.oidc_jwks_timeout,
        cache_seconds=settings.oidc_jwks_cache_seconds,
        cooldown_seconds=settings.oidc_jwks_cooldown_seconds,
        allow_insecure_localhost=settings.oidc_allow_insecure_localhost,
    )


def get_current_claims(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> Mapping[str, Any]:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        verifier = get_oidc_verifier()
    except OIDCConfigurationError as exc:
        raise HTTPException(status_code=503, detail="Identity provider is misconfigured") from exc
    if verifier is None:
        raise HTTPException(status_code=503, detail="Identity provider is not configured")
    try:
        return verifier.verify(credentials.credentials)
    except OIDCAuthenticationError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid access token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
