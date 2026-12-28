"""Typed application exceptions and FastAPI error handlers."""

import logging

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

logger = logging.getLogger("voxareel.api")


class AppError(Exception):
    """Base error with safe client-facing message and HTTP status code."""

    def __init__(
        self,
        message: str,
        status_code: int = 400,
        error_code: str = "app_error",
        details: dict[str, object] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_code = error_code
        self.details = details or {}


class ConfigurationError(AppError):
    """Raised when a required external service or API key is missing."""

    def __init__(self, message: str, missing_vars: list[str] | None = None) -> None:
        super().__init__(
            message=message,
            status_code=503,
            error_code="service_not_configured",
            details={"missing_env_vars": missing_vars or []},
        )


class AuthenticationError(AppError):
    """Raised when authentication credentials are missing or invalid."""

    def __init__(self, message: str = "Authentication required.") -> None:
        super().__init__(message=message, status_code=401, error_code="unauthorized")


class AuthorizationError(AppError):
    """Raised when an authenticated user lacks access to a resource."""

    def __init__(self, message: str = "You do not have access to this resource.") -> None:
        super().__init__(message=message, status_code=403, error_code="forbidden")


class ResourceNotFoundError(AppError):
    """Raised when a requested record does not exist."""

    def __init__(self, message: str = "Requested resource not found.") -> None:
        super().__init__(message=message, status_code=404, error_code="not_found")


class ValidationDomainError(AppError):
    """Raised for domain validation failures (file type, size, invalid path)."""

    def __init__(self, message: str) -> None:
        super().__init__(message=message, status_code=400, error_code="validation_error")


class RateLimitExceededError(AppError):
    """Raised when a caller exceeds the endpoint rate limit."""

    def __init__(self, retry_after_sec: int = 60) -> None:
        super().__init__(
            message="Too many requests. Please wait before trying again.",
            status_code=429,
            error_code="rate_limit_exceeded",
            details={"retry_after_sec": retry_after_sec},
        )


class NotImplementedPhaseError(AppError):
    """Explicit placeholder for endpoints scheduled in a later phase."""

    def __init__(self, message: str, phase: str) -> None:
        super().__init__(
            message=message,
            status_code=501,
            error_code="not_implemented_yet",
            details={"scheduled_phase": phase},
        )


def register_exception_handlers(app: FastAPI) -> None:
    """Register clean JSON exception handlers that never leak secrets or traces."""

    @app.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": {
                    "code": exc.error_code,
                    "message": exc.message,
                    "details": exc.details,
                }
            },
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        # Log class name and path only; avoid logging headers/body/tokens.
        logger.exception("Unhandled %s on %s", type(exc).__name__, request.url.path)
        return JSONResponse(
            status_code=500,
            content={
                "error": {
                    "code": "internal_server_error",
                    "message": "An unexpected internal error occurred.",
                    "details": {},
                }
            },
        )
