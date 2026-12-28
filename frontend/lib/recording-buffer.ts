"use client";

/**
 * In-memory holder for the active tab's recorded webcam Blob so /review
 * can upload the real binary bytes to FastAPI after navigating from /interview.
 */
let activeBlob: Blob | null = null;
let activeFilename = "interview.webm";
let activeObjectUrl: string | null = null;

export function setRecordedBlob(blob: Blob, mimeType: string): string {
  clearRecordedBlob();
  activeBlob = blob;
  const ext = mimeType.includes("mp4") ? "mp4" : mimeType.includes("quicktime") ? "mov" : "webm";
  activeFilename = `interview-${Date.now()}.${ext}`;
  activeObjectUrl = URL.createObjectURL(blob);
  return activeObjectUrl;
}

export function getRecordedBlob(): { blob: Blob; filename: string; objectUrl: string } | null {
  if (!activeBlob || !activeObjectUrl) return null;
  return { blob: activeBlob, filename: activeFilename, objectUrl: activeObjectUrl };
}

export function clearRecordedBlob(): void {
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
  }
  activeBlob = null;
  activeObjectUrl = null;
}
