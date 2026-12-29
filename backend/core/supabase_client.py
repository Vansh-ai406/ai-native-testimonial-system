"""Lightweight async Supabase Auth, PostgREST, and Storage client.

Uses httpx directly for full Python 3.13 compatibility, minimal dependencies,
and transparent request handling. Raises explicit ConfigurationError (HTTP 503)
whenever required Supabase environment variables are missing or placeholders.
"""

from typing import Any

import httpx

from core.config import Settings, get_settings
from core.exceptions import (
    AppError,
    AuthenticationError,
    ConfigurationError,
    ResourceNotFoundError,
)


class SupabaseClient:
    """Async client encapsulating privileged backend calls to Supabase."""

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()

    def ensure_configured(self) -> None:
        """Fail fast with clear guidance if Supabase env vars are missing."""
        missing: list[str] = []
        if not self.settings.supabase_url or "your-project-id" in self.settings.supabase_url:
            missing.append("SUPABASE_URL")
        if not self.settings.supabase_anon_key or self.settings.supabase_anon_key.startswith("your_"):
            missing.append("SUPABASE_ANON_KEY")
        if (
            not self.settings.supabase_service_role_key
            or self.settings.supabase_service_role_key.startswith("your_")
        ):
            missing.append("SUPABASE_SERVICE_ROLE_KEY")
        if missing:
            raise ConfigurationError(
                message=(
                    "Supabase is not configured yet. Set the required variables in "
                    "backend/.env and apply backend/migrations/001_initial_schema.sql."
                ),
                missing_vars=missing,
            )

    @property
    def _base_url(self) -> str:
        return self.settings.supabase_url.rstrip("/")

    def _service_headers(self, extra: dict[str, str] | None = None) -> dict[str, str]:
        headers = {
            "apikey": self.settings.supabase_service_role_key,
            "Authorization": f"Bearer {self.settings.supabase_service_role_key}",
            "Content-Type": "application/json",
        }
        if extra:
            headers.update(extra)
        return headers

    async def verify_user_jwt(self, access_token: str) -> dict[str, Any]:
        """Verify a Supabase Auth JWT via /auth/v1/user and return user metadata."""
        self.ensure_configured()
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(
                f"{self._base_url}/auth/v1/user",
                headers={
                    "apikey": self.settings.supabase_anon_key,
                    "Authorization": f"Bearer {access_token}",
                },
            )
        if response.status_code in (401, 403):
            raise AuthenticationError("Invalid or expired authentication token.")
        if response.status_code >= 400:
            raise AppError(
                message="Failed to verify authentication token with Supabase.",
                status_code=502,
                error_code="auth_provider_error",
            )
        return response.json()

    async def select(
        self,
        table: str,
        *,
        filters: dict[str, str] | None = None,
        order: str | None = None,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        """Query rows from a Supabase table using PostgREST."""
        self.ensure_configured()
        params: dict[str, str] = {"select": "*", "limit": str(limit)}
        if filters:
            params.update(filters)
        if order:
            params["order"] = order

        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(
                f"{self._base_url}/rest/v1/{table}",
                params=params,
                headers=self._service_headers(),
            )
        if response.status_code >= 400:
            raise AppError(
                message=f"Database query failed for table '{table}'.",
                status_code=502,
                error_code="database_error",
            )
        return response.json()

    async def insert(self, table: str, payload: dict[str, Any]) -> dict[str, Any]:
        """Insert a row and return the inserted representation."""
        self.ensure_configured()
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(
                f"{self._base_url}/rest/v1/{table}",
                json=payload,
                headers=self._service_headers({"Prefer": "return=representation"}),
            )
        if response.status_code >= 400:
            raise AppError(
                message=f"Database insert failed for table '{table}'.",
                status_code=502,
                error_code="database_error",
            )
        rows = response.json()
        return rows[0] if isinstance(rows, list) and rows else rows

    async def upsert_user(self, user_id: str, email: str | None = None) -> dict[str, Any]:
        """Ensure an authenticated auth.users row also exists in public.users."""
        self.ensure_configured()
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(
                f"{self._base_url}/rest/v1/users",
                params={"on_conflict": "id"},
                json={"id": user_id, "email": email},
                headers=self._service_headers(
                    {"Prefer": "resolution=merge-duplicates,return=representation"}
                ),
            )
        if response.status_code >= 400:
            raise AppError(
                message="Failed to sync authenticated user profile.",
                status_code=502,
                error_code="database_error",
            )
        rows = response.json()
        return rows[0] if isinstance(rows, list) and rows else rows

    async def update(
        self,
        table: str,
        *,
        filters: dict[str, str],
        payload: dict[str, Any],
    ) -> dict[str, Any] | None:
        """Update matching rows in a Supabase table using PostgREST."""
        self.ensure_configured()
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.patch(
                f"{self._base_url}/rest/v1/{table}",
                params=filters,
                json=payload,
                headers=self._service_headers({"Prefer": "return=representation"}),
            )
        if response.status_code >= 400:
            raise AppError(
                message=f"Database update failed for table '{table}'.",
                status_code=502,
                error_code="database_error",
            )
        rows = response.json()
        return rows[0] if isinstance(rows, list) and rows else None

    async def upload_private_object(
        self,
        bucket: str,
        object_path: str,
        content: bytes,
        content_type: str,
    ) -> str:
        """Upload raw bytes to a private Supabase Storage bucket."""
        self.ensure_configured()
        headers = {
            "apikey": self.settings.supabase_service_role_key,
            "Authorization": f"Bearer {self.settings.supabase_service_role_key}",
            "Content-Type": content_type,
            "x-upsert": "false",
        }
        async with httpx.AsyncClient(timeout=120.0) as client:
            response = await client.post(
                f"{self._base_url}/storage/v1/object/{bucket}/{object_path}",
                content=content,
                headers=headers,
            )
        if response.status_code >= 400:
            raise AppError(
                message="Failed to upload media object to private storage.",
                status_code=502,
                error_code="storage_upload_error",
            )
        return object_path

    async def create_signed_url(
        self,
        bucket: str,
        object_path: str,
        expires_in_sec: int | None = None,
    ) -> str:
        """Generate a short-lived signed URL for an object in a private bucket."""
        self.ensure_configured()
        expires = expires_in_sec or self.settings.signed_url_expires_sec
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(
                f"{self._base_url}/storage/v1/object/sign/{bucket}/{object_path}",
                json={"expiresIn": expires},
                headers=self._service_headers(),
            )
        if response.status_code == 404:
            raise ResourceNotFoundError("Stored media file was not found.")
        if response.status_code >= 400:
            raise AppError(
                message="Failed to generate signed media URL.",
                status_code=502,
                error_code="storage_sign_error",
            )
        data = response.json()
        signed_path = data.get("signedURL") or data.get("signedUrl") or ""
        if signed_path.startswith("http"):
            return signed_path
        return f"{self._base_url}/storage/v1{signed_path}"

    async def download_private_object(self, bucket: str, object_path: str) -> bytes:
        """Download raw bytes from a private Supabase Storage bucket."""
        self.ensure_configured()
        async with httpx.AsyncClient(timeout=120.0) as client:
            response = await client.get(
                f"{self._base_url}/storage/v1/object/authenticated/{bucket}/{object_path}",
                headers={
                    "apikey": self.settings.supabase_service_role_key,
                    "Authorization": f"Bearer {self.settings.supabase_service_role_key}",
                },
            )
        if response.status_code == 404:
            raise ResourceNotFoundError("Stored media file was not found.")
        if response.status_code >= 400:
            raise AppError(
                message="Failed to download media object from private storage.",
                status_code=502,
                error_code="storage_download_error",
            )
        return response.content

    async def delete_private_object(self, bucket: str, object_path: str) -> None:
        """Delete an object from a private Supabase Storage bucket to free space."""
        self.ensure_configured()
        async with httpx.AsyncClient(timeout=30.0) as client:
            await client.delete(
                f"{self._base_url}/storage/v1/object/{bucket}/{object_path}",
                headers={
                    "apikey": self.settings.supabase_service_role_key,
                    "Authorization": f"Bearer {self.settings.supabase_service_role_key}",
                },
            )
