"""Unit tests for video upload validation and path-traversal protection."""

import pytest

from core.exceptions import ValidationDomainError
from utils.file_validation import (
    build_safe_storage_path,
    normalize_content_type,
    resolve_safe_temp_path,
    validate_video_upload,
)


def test_normalize_content_type_strips_codecs() -> None:
    assert normalize_content_type("video/webm;codecs=vp9,opus") == "video/webm"
    assert normalize_content_type("VIDEO/MP4 ") == "video/mp4"
    assert normalize_content_type(None) == ""


def test_validate_video_upload_accepts_valid_webm() -> None:
    mime, ext = validate_video_upload(
        filename="interview.webm",
        content_type="video/webm;codecs=vp8,opus",
        size_bytes=1024,
        max_size_bytes=5 * 1024 * 1024,
    )
    assert mime == "video/webm"
    assert ext == ".webm"


def test_validate_video_upload_rejects_empty_file() -> None:
    with pytest.raises(ValidationDomainError, match="empty"):
        validate_video_upload(
            filename="interview.mp4",
            content_type="video/mp4",
            size_bytes=0,
            max_size_bytes=1024,
        )


def test_validate_video_upload_rejects_oversized_file() -> None:
    with pytest.raises(ValidationDomainError, match="maximum"):
        validate_video_upload(
            filename="big.mp4",
            content_type="video/mp4",
            size_bytes=2 * 1024 * 1024,
            max_size_bytes=1 * 1024 * 1024,
        )


def test_validate_video_upload_rejects_disallowed_mime() -> None:
    with pytest.raises(ValidationDomainError, match="Unsupported video content type"):
        validate_video_upload(
            filename="malware.exe",
            content_type="application/octet-stream",
            size_bytes=500,
            max_size_bytes=1024,
        )


def test_validate_video_upload_rejects_disallowed_extension() -> None:
    with pytest.raises(ValidationDomainError, match="Unsupported file extension"):
        validate_video_upload(
            filename="spoofed.sh",
            content_type="video/mp4",
            size_bytes=500,
            max_size_bytes=1024,
        )


def test_build_safe_storage_path_ignores_raw_filenames() -> None:
    path = build_safe_storage_path("user-123", "session-456", ".webm")
    assert path.startswith("user-123/session-456/")
    assert path.endswith(".webm")
    assert ".." not in path


def test_resolve_safe_temp_path_blocks_traversal(tmp_path) -> None:
    safe = resolve_safe_temp_path(str(tmp_path), "clip.mp4")
    assert safe.parent == tmp_path.resolve()

    with pytest.raises(ValidationDomainError, match="traversal"):
        resolve_safe_temp_path(str(tmp_path), "../../etc/passwd")
