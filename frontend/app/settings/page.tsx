"use client";

import { CheckCircle2, RefreshCw, Server, ShieldAlert, XCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { API_BASE_URL, fetchHealth, type HealthResponse } from "@/lib/api";

const PROVIDERS = [
  {
    name: "Google Gemini Flash",
    role: "Dynamic interview questioning",
    envVar: "GEMINI_API_KEY (backend only)",
    phase: "Phase 4",
  },
  {
    name: "Groq / Deepgram STT",
    role: "Speech-to-text with word timestamps",
    envVar: "GROQ_API_KEY / DEEPGRAM_API_KEY (backend only)",
    phase: "Phase 5",
  },
  {
    name: "Edge TTS (Optional ElevenLabs)",
    role: "Interviewer spoken voice",
    envVar: "No key needed for Edge TTS",
    phase: "Phase 4",
  },
  {
    name: "Supabase (DB, Auth, Storage)",
    role: "PostgreSQL RLS + private video buckets",
    envVar: "SUPABASE_URL + keys (service-role backend only)",
    phase: "Phase 3",
  },
  {
    name: "FFmpeg Rendering Engine",
    role: "9:16 crop, captions, silence removal, music",
    envVar: "Local binary / Docker image",
    phase: "Phase 5–6",
  },
];

export default function SettingsPage() {
  const [status, setStatus] = useState<"checking" | "online" | "offline">("checking");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const checkBackend = useCallback(async () => {
    setStatus("checking");
    setError(null);
    try {
      const data = await fetchHealth();
      setHealth(data);
      setStatus("online");
    } catch {
      setHealth(null);
      setStatus("offline");
      setError(`Could not reach ${API_BASE_URL}/health. Ensure FastAPI is running on port 8000.`);
    }
  }, []);

  useEffect(() => {
    void checkBackend();
  }, [checkBackend]);

  return (
    <AppShell
      title="Settings & System Status"
      subtitle="Verify live connectivity to the FastAPI backend and review upcoming service integrations."
    >
      {/* Live Backend Health Check */}
      <section className="glass-panel mb-6 rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-400/25 bg-blue-500/10 text-blue-300">
              <Server className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-white">FastAPI Backend</h2>
              <p className="font-mono text-xs text-slate-400">{API_BASE_URL}/health</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void checkBackend()}
            disabled={status === "checking"}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/5 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${status === "checking" ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Re-check Health
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm">
          {status === "online" && health && (
            <div className="flex flex-wrap items-center gap-3 text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Online — <strong className="text-white">{health.service}</strong> v
                {health.version} ({health.environment})
              </span>
            </div>
          )}
          {status === "offline" && (
            <div className="flex items-start gap-2.5 text-amber-200">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
          {status === "checking" && (
            <p className="text-slate-300">Checking backend health endpoint...</p>
          )}
        </div>
      </section>

      {/* Provider Overview */}
      <section className="glass-panel rounded-2xl p-6">
        <div className="mb-4 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-blue-300" aria-hidden="true" />
          <h2 className="text-base font-semibold text-white">
            External Integrations & Secret Isolation
          </h2>
        </div>
        <p className="mb-5 text-xs text-slate-400">
          Private API keys and the Supabase service-role key are never exposed to
          browser code. Configure them strictly in <code className="text-slate-200">backend/.env</code>.
        </p>

        <div className="divide-y divide-white/10">
          {PROVIDERS.map((provider) => (
            <div
              key={provider.name}
              className="flex flex-col justify-between gap-2 py-3.5 sm:flex-row sm:items-center"
            >
              <div>
                <p className="text-sm font-medium text-white">{provider.name}</p>
                <p className="text-xs text-slate-400">{provider.role}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <code className="rounded bg-white/5 px-2 py-1 font-mono text-[11px] text-slate-300">
                  {provider.envVar}
                </code>
                <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[11px] text-slate-300">
                  {provider.phase}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
