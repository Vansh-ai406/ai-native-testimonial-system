import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clapperboard,
  Clock,
  Mic,
  Plus,
} from "lucide-react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { DemoBanner } from "@/components/DemoBanner";
import { DEMO_PROJECTS } from "@/lib/demo-data";

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function DashboardPage() {
  const totalInterviews = DEMO_PROJECTS.length;
  const totalReels = DEMO_PROJECTS.reduce((acc, p) => acc + p.reelCount, 0);
  const activeJobs = DEMO_PROJECTS.filter((p) => p.status === "processing").length;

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
      <DemoBanner message="Metrics and project rows below are UI preview samples. Live Supabase persistence and per-user data isolation connect in Phase 3." />

      {/* Stat Cards */}
      <section aria-label="Workspace metrics" className="grid gap-4 sm:grid-cols-3">
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-300">
            <span>Total Interviews</span>
            <Mic className="h-4 w-4 text-blue-300" aria-hidden="true" />
          </div>
          <p className="mt-3 text-3xl font-bold text-white">{totalInterviews}</p>
          <p className="mt-1 text-xs text-slate-400">Sample projects (Phase 2)</p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-300">
            <span>Generated Reels</span>
            <Clapperboard className="h-4 w-4 text-violet-300" aria-hidden="true" />
          </div>
          <p className="mt-3 text-3xl font-bold text-white">{totalReels}</p>
          <p className="mt-1 text-xs text-slate-400">4 styles per completed interview</p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-300">
            <span>Active Processing</span>
            <Activity className="h-4 w-4 text-cyan-300" aria-hidden="true" />
          </div>
          <p className="mt-3 text-3xl font-bold text-white">{activeJobs}</p>
          <p className="mt-1 text-xs text-slate-400">Real job polling arrives in Phase 5</p>
        </div>
      </section>

      {/* Recent Projects Table */}
      <section className="glass-panel mt-6 overflow-hidden rounded-2xl">
        <div className="flex flex-col justify-between gap-2 border-b border-white/10 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-white">Recent Projects</h2>
            <p className="text-xs text-slate-400">
              Previous testimonial sessions and their pipeline status
            </p>
          </div>
          <Link
            href="/reels"
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-300 hover:text-blue-200"
          >
            View all reels
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400">
                <th className="px-5 py-3 font-medium">Business</th>
                <th className="px-5 py-3 font-medium">Category</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Duration</th>
                <th className="px-5 py-3 font-medium">Reels</th>
                <th className="px-5 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {DEMO_PROJECTS.map((project) => (
                <tr
                  key={project.id}
                  className="transition hover:bg-white/[0.03]"
                >
                  <td className="px-5 py-4 font-medium text-white">
                    {project.businessName}
                  </td>
                  <td className="px-5 py-4 text-slate-300">{project.category}</td>
                  <td className="px-5 py-4">
                    {project.status === "completed" ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-200">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Completed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-0.5 text-xs font-medium text-cyan-200">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        Processing
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4 font-mono text-xs text-slate-300">
                    {formatDuration(project.durationSec)}
                  </td>
                  <td className="px-5 py-4 text-slate-300">
                    {project.reelCount > 0 ? `${project.reelCount} reels` : "—"}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <Link
                      href={project.status === "completed" ? "/reels" : "/processing"}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-blue-400/40 hover:text-white"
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
      </section>
    </AppShell>
  );
}
