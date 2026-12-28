import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#060913] px-6 py-16 text-slate-100">
      <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-white/5 p-8 backdrop-blur-xl">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
          <Sparkles className="h-3.5 w-3.5" />
          Phase 1 — Project Foundation Ready
        </div>

        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
          AI-Native Autonomous Testimonial System
        </h1>

        <p className="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">
          Monorepo foundation is running. In Phase 2 we will build the full SaaS
          interface: Landing Page, Dashboard, Business Context Form, Live AI
          Interview Room, Review Studio, Processing Tracker, and Multi-Reel
          Gallery.
        </p>

        <div className="mt-6 grid gap-3 text-sm text-slate-300">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>Next.js App Router + TypeScript + Tailwind CSS</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              Backend API configured at{" "}
              <code className="rounded bg-white/10 px-1.5 py-0.5 text-xs text-blue-200">
                {apiUrl}
              </code>
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>Isolated Git repository with secret protection (.gitignore)</span>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <a
            href={`${apiUrl}/docs`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-500"
          >
            Backend OpenAPI Docs
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </div>
    </main>
  );
}
