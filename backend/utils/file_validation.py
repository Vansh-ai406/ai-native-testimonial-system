"""Safe file validation and storage path helpers."""

from pathlib import Path
from uuid import uuid4

from core.exceptions import ValidationDomainError

ALLOWED_VIDEO_CONTENT_TYPES: dict[str, str] = {
    "video/webm": ".webm",
    "video/mp4": ".mp4",
    "video/quicktime": ".mov",
    "video/x-matroska": ".mkv",
}

ALLOWED_VIDEO_EXTENSIONS = set(ALLOWED_VIDEO_CONTENT_TYPES.values())


def normalize_content_type(raw_content_type: str | None) -> str:
    """Strip optional codec parameters like 'video/webm;codecs=vp9,opus'."""
    if not raw_content_type:
        return ""
    return raw_content_type.split(";", 1)[0].strip().lower()


def validate_video_upload(
    *,
    filename: str | None,
    content_type: str | None,
    size_bytes: int,
    max_size_bytes: int,
) -> tuple[str, str]:
    """Validate uploaded video metadata and return (normalized_mime, safe_extension).

    Rejects empty files, oversized payloads, disallowed MIME types, and
    suspicious extensions to protect FFmpeg and storage buckets.
    """
    if size_bytes <= 0:
        raise ValidationDomainError("Uploaded file is empty.")

    if size_bytes > max_size_bytes:
        max_mb = max_size_bytes // (1024 * 1024)
        raise ValidationDomainError(f"Video exceeds the maximum allowed size of {max_mb} MB.")

    normalized_mime = normalize_content_type(content_type)
    if normalized_mime not in ALLOWED_VIDEO_CONTENT_TYPES:
        allowed = ", ".join(sorted(ALLOWED_VIDEO_CONTENT_TYPES.keys()))
        raise ValidationDomainError(
            f"Unsupported video content type '{normalized_mime or 'unknown'}'. Allowed: {allowed}."
        )

    expected_ext = ALLOWED_VIDEO_CONTENT_TYPES[normalized_mime]
    if filename:
        raw_ext = Path(filename).suffix.lower()
        if raw_ext and raw_ext not in ALLOWED_VIDEO_EXTENSIONS:
            raise ValidationDomainError(
                f"Unsupported file extension '{raw_ext}'. Allowed: {', '.join(sorted(ALLOWED_VIDEO_EXTENSIONS))}."
            )

    return normalized_mime, expected_ext


def build_safe_storage_path(user_id: str, session_id: str, extension: str) -> str:
    """Build a collision-free, traversal-safe private storage path.

    Layout: <user_id>/<session_id>/<uuid><ext>
    Never incorporates raw user-supplied filenames.
    """
    safe_user = Path(user_id).name
    safe_session = Path(session_id).name
    if not safe_user or not safe_session or safe_user in (".", "..") or safe_session in (".", ".."):
        raise ValidationDomainError("Invalid user or session identifier for storage path.")
    if extension not in ALLOWED_VIDEO_EXTENSIONS:
        raise ValidationDomainError("Invalid media extension.")
    return f"{safe_user}/{safe_session}/{uuid4().hex}{extension}"


def resolve_safe_temp_path(base_dir: str, relative_name: str) -> Path:
    """Resolve a path strictly inside base_dir, blocking path traversal."""
    root = Path(base_dir).resolve()
    target = (root / relative_name).resolve()
    if root != target and root not in target.parents:
        raise ValidationDomainError("Path traversal attempt detected.")
    return target
