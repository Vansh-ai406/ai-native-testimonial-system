"use client";

/**
 * Persistent recording buffer backed by in-memory cache + IndexedDB.
 * Survives Next.js route transitions, dev-mode chunk compiles, React StrictMode,
 * and even full page refreshes — supporting large real webcam videos (100+ MB).
 */

const DB_NAME = "voxareel_media_db";
const STORE_NAME = "recordings";
const RECORD_KEY = "latest";

interface StoredRecording {
  blob: Blob;
  filename: string;
  mimeType: string;
}

let activeBlob: Blob | null = null;
let activeFilename = "interview.webm";
let activeObjectUrl: string | null = null;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

async function writeToDb(record: StoredRecording): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(record, RECORD_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("IndexedDB write failed"));
    };
  });
}

async function readFromDb(): Promise<StoredRecording | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).get(RECORD_KEY);
    req.onsuccess = () => {
      db.close();
      const val = req.result as StoredRecording | undefined;
      resolve(val?.blob ? val : null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error("IndexedDB read failed"));
    };
  });
}

async function deleteFromDb(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(RECORD_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      resolve();
    };
  });
}

export async function setRecordedBlob(blob: Blob, mimeType: string): Promise<string> {
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
  }
  const ext = mimeType.includes("mp4")
    ? "mp4"
    : mimeType.includes("quicktime")
      ? "mov"
      : "webm";
  activeBlob = blob;
  activeFilename = `interview-${Date.now()}.${ext}`;
  activeObjectUrl = URL.createObjectURL(blob);

  try {
    await writeToDb({ blob, filename: activeFilename, mimeType });
  } catch {
    // In-memory cache still works for the active tab if IndexedDB is blocked.
  }

  return activeObjectUrl;
}

export function getRecordedBlob(): { blob: Blob; filename: string; objectUrl: string } | null {
  if (!activeBlob || !activeObjectUrl) return null;
  return { blob: activeBlob, filename: activeFilename, objectUrl: activeObjectUrl };
}

export async function getRecordedBlobAsync(): Promise<{
  blob: Blob;
  filename: string;
  objectUrl: string;
} | null> {
  if (activeBlob && activeObjectUrl) {
    return { blob: activeBlob, filename: activeFilename, objectUrl: activeObjectUrl };
  }
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return null;
  }
  try {
    const saved = await readFromDb();
    if (!saved) return null;
    activeBlob = saved.blob;
    activeFilename = saved.filename;
    activeObjectUrl = URL.createObjectURL(saved.blob);
    return { blob: activeBlob, filename: activeFilename, objectUrl: activeObjectUrl };
  } catch {
    return null;
  }
}

export function clearRecordedBlob(): void {
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
  }
  activeBlob = null;
  activeObjectUrl = null;
  if (typeof window !== "undefined" && typeof indexedDB !== "undefined") {
    void deleteFromDb().catch(() => undefined);
  }
}
