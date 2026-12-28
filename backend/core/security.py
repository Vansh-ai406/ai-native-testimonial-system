"""Authentication dependencies, user isolation, and API rate limiting."""

import time
from collections import defaultdict, deque
from typing import Any

from fastapi import Depends, Header, Request

from core.config import get_settings
from core.exceptions import AuthenticationError, RateLimitExceededError
from core.supabase_client import SupabaseClient


class AuthenticatedUser:
    """Verified Supabase user extracted from Authorization Bearer JWT."""

    def __init__(self, user_id: str, email: str | None = None, raw: dict[str, Any] | None = None):
        self.id = user_id
        self.email = email
        self.raw = raw or {}


def get_supabase_client() -> SupabaseClient:
    """Dependency provider for SupabaseClient (easy to override in tests)."""
    return SupabaseClient()


async def get_current_user(
    authorization: str | None = Header(default=None),
    supabase: SupabaseClient = Depends(get_supabase_client),
) -> AuthenticatedUser:
    """Extract and verify a Supabase Bearer JWT on protected endpoints."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise AuthenticationError("Missing Bearer token in Authorization header.")

    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise AuthenticationError("Bearer token cannot be empty.")

    user_data = await supabase.verify_user_jwt(token)
    user_id = user_data.get("id")
    if not user_id:
        raise AuthenticationError("Token did not resolve to a valid user.")
    return AuthenticatedUser(
        user_id=str(user_id),
        email=user_data.get("email"),
        raw=user_data,
    )


class SlidingWindowRateLimiter:
    """Simple in-memory per-client rate limiter for expensive AI/media endpoints.

    Note: For multi-replica production deployments, swap backing store to Redis.
    """

    def __init__(self, max_requests: int, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        bucket = self._hits[key]
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= self.max_requests:
            retry_after = max(1, int(self.window_seconds - (now - bucket[0])))
            raise RateLimitExceededError(retry_after_sec=retry_after)
        bucket.append(now)

    def reset(self) -> None:
        self._hits.clear()


_ai_rate_limiter = SlidingWindowRateLimiter(
    max_requests=get_settings().rate_limit_ai_per_minute,
    window_seconds=60,
)


async def enforce_ai_rate_limit(request: Request) -> None:
    """FastAPI dependency limiting requests per client IP to AI endpoints."""
    client_host = request.client.host if request.client else "unknown"
    _ai_rate_limiter.check(client_host)
