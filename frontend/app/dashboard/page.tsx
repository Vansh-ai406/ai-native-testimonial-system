"use client";

import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clapperboard,
  Clock,
  Loader2,
  Mic,
  Plus,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { DemoBanner } from "@/components/DemoBanner";
import { useAuth } from "@/hooks/useAuth";
import {
  listBusinessProfiles,
  listInterviewSessions,
  type BackendBusinessProfile,
  type BackendInterviewSession,
} from "@/lib/api";
import { DEMO_PROJECTS } from "@/lib/demo-data";

export default function DashboardPage() {
  const auth = useAuth();
  const [sessions, setSessions] = useState<BackendInterviewSession[] | null>(null);
  const [profiles, setProfiles] = useState<Record<string, BackendBusinessProfile>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!auth.accessToken) {
      setSessions(null);
      return;
    }
    let active = true;
    setLoading(true);
    void Promise.all([
      listInterviewSessions(auth.accessToken),
      listBusinessProfiles(auth.accessToken),
    ])
      .then(([sessionRows, profileRows]) => {
        if (!active) return;
        const map: Record<string, BackendBusinessProfile> = {};
        profileRows.forEach((p) => {
          map[p.id] = p;
        });
        setProfiles(map);
        setSessions(sessionRows);
      })
      .catch(() => {
        if (active) setSessions([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [auth.accessToken]);

  const isSignedIn = Boolean(auth.user && sessions !== null);
  const totalInterviews = isSignedIn ? sessions!.length : DEMO_PROJECTS.length;
  const completedCount = isSignedIn
    ? sessions!.filter((s) => s.status === "completed").length
    : DEMO_PROJECTS.filter((p) => p.status === "completed").length;
  const activeJobs = isSignedIn
    ? sessions!.filter((s) => s.status === "processing").length
    : DEMO_PROJECTS.filter((p) => p.status === "processing").length;

  return (
    <AppShell
      title="Dashboard"
      subtitle="Overview of your autonomous testimonial interviews, processing queue, and generated 9:16 reels."
      actions={
        <Link
          href="/interview"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:from-blue-500 hover:to-violet-500"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Testimonial
        </Link>
      }
    >
      {!auth.loading && !auth.user && (
        <DemoBanner message="Showing sample preview projects because you are signed out. Sign in to view and manage your private Supabase interviews and reels." />
      )}

      <section aria-label="Workspace metrics" className="grid gap-4 sm:grid-cols-3">
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-300">
            <span>Total Interviews</span>
            <Mic className="h-4 w-4 text-blue-300" aria-hidden="true" />
          </div>
          <p className="mt-3 text-3xl font-bold text-white">{totalInterviews}</p>
          <p className="mt-1 text-xs text-slate-400">
            {isSignedIn ? "Live Supabase records" : "Sample preview"}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-300">
            <span>Completed Sessions</span>
            <Clapperboard className="h-4 w-4 text-violet-300" aria-hidden="true" />
          </div>
          <p className="mt-3 text-3xl font-bold text-white">{completedCount}</p>
          <p className="mt-1 text-xs text-slate-400">4 reels generated per completion</p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-300">
            <span>Active Processing</span>
            <Activity className="h-4 w-4 text-cyan-300" aria-hidden="true" />
          </div>
          <p className="mt-3 text-3xl font-bold text-white">{activeJobs}</p>
          <p className="mt-1 text-xs text-slate-400">Real FFmpeg pipeline jobs</p>
        </div>
      </section>

      <section className="glass-panel mt-6 overflow-hidden rounded-2xl">
        <div className="flex flex-col justify-between gap-2 border-b border-white/10 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-white">Recent Projects</h2>
            <p className="text-xs text-slate-400">
              {isSignedIn
                ? "Your private testimonial sessions synced from Supabase"
                : "Sample testimonial sessions (sign in for your live data)"}
            </p>
          </div>
          <Link
            href="/reels"
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-300 hover:text-blue-200"
          >
            View reels
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin text-blue-300" aria-hidden="true" />
            Loading your projects...
          </div>
        ) : isSignedIn && sessions!.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-white">No interviews yet</p>
            <p className="mt-1 text-xs text-slate-400">
              Start your first AI-guided interview to generate 4 Instagram-ready reels.
            </p>
            <Link
              href="/interview"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Start First Interview
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-3 font-medium">Business</th>
                  <th className="px-5 py-3 font-medium">Category</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {isSignedIn
                  ? sessions!.map((s) => {
                      const profile = profiles[s.business_profile_id];
                      const done = s.status === "completed";
                      return (
                        <tr key={s.id} className="transition hover:bg-white/[0.03]">
                          <td className="px-5 py-4 font-medium text-white">
                            {profile?.business_name ?? "Testimonial Session"}
                          </td>
                          <td className="px-5 py-4 text-slate-300">
                            {profile?.category ?? "—"}
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                                done
                                  ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
                                  : "border-cyan-400/30 bg-cyan-500/10 text-cyan-200"
                              }`}
                            >
                              {done ? (
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <Clock className="h-3 w-3" aria-hidden="true" />
                              )}
                              {s.status.replaceAll("_", " ")}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-right">
                            <Link
                              href={
                                done
                                  ? `/reels?sessionId=${encodeURIComponent(s.id)}`
                                  : `/processing?sessionId=${encodeURIComponent(s.id)}`
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-blue-400/40 hover:text-white"
                            >
                              {done ? "Open Reels" : "View Pipeline"}
                              <ArrowRight className="h-3 w-3" aria-hidden="true" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  : DEMO_PROJECTS.map((project) => (
                      <tr key={project.id} className="transition hover:bg-white/[0.03]">
                        <td className="px-5 py-4 font-medium text-white">
                          {project.businessName}
                        </td>
                        <td className="px-5 py-4 text-slate-300">{project.category}</td>
                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                              project.status === "completed"
                                ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
                                : "border-cyan-400/30 bg-cyan-500/10 text-cyan-200"
                            }`}
                          >
                            {project.status}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <Link
                            href={project.status === "completed" ? "/reels" : "/processing"}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-blue-400/40 hover:text-white"
                          >
                            {project.status === "completed" ? "Open Reels" : "View Pipeline"}
                            <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppShell>
  );
}
