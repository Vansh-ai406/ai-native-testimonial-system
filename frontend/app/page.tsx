import {
  ArrowRight,
  AudioWaveform,
  Clapperboard,
  Cpu,
  Layers,
  Mic,
  ShieldCheck,
  Sparkles,
  Subtitles,
  Video,
} from "lucide-react";
import Link from "next/link";
import { PublicHeader } from "@/components/PublicHeader";
import { DEMO_REELS } from "@/lib/demo-data";

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Set Business Context",
    description:
      "Tell the interviewer about your product, audience, tone, and language so questions feel tailored — never scripted.",
    icon: Layers,
  },
  {
    step: "02",
    title: "Record an AI-Guided Interview",
    description:
      "Gemini Flash drives follow-up questions in real time with natural TTS voice while the browser captures HD webcam footage.",
    icon: Mic,
  },
  {
    step: "03",
    title: "Ship Four Vertical Reels",
    description:
      "Our FFmpeg pipeline trims silences, reframes to 9:16 with blurred fill, burns captions, mixes music, and exports four styles.",
    icon: Clapperboard,
  },
];

const FEATURES = [
  {
    icon: Cpu,
    title: "Dynamic Gemini Questioning",
    description:
      "Follow-up questions adapt to what the customer actually said, avoiding repetition and keeping stories concise.",
  },
  {
    icon: AudioWaveform,
    title: "Smart Silence & Pause Control",
    description:
      "Detects dead air without clipping natural breathing or word boundaries using configurable Pydub & FFmpeg thresholds.",
  },
  {
    icon: Video,
    title: "Automated 9:16 Vertical Reframing",
    description:
      "Converts landscape webcam recordings into crisp 1080×1920 frames with blurred fills and subtle Ken Burns zoom.",
  },
  {
    icon: Subtitles,
    title: "Captions & Balanced Audio",
    description:
      "Word-level STT powers burned-in captions alongside loudness-normalized speech and ducked background music.",
  },
  {
    icon: Clapperboard,
    title: "Four Distinct Reel Cuts",
    description:
      "One recording produces Hook, Story, Montage, and Testimonial edits — each with its own pacing and segment logic.",
  },
  {
    icon: ShieldCheck,
    title: "Private-by-Default Storage",
    description:
      "Raw customer footage stays in private buckets served via signed URLs, with API keys strictly isolated on the backend.",
  },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:pt-24">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-3.5 py-1 text-xs font-medium text-blue-200">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Autonomous AI Video Pipeline
              </div>

              <h1 className="text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
                Turn raw customer interviews into{" "}
                <span className="bg-gradient-to-r from-blue-400 via-indigo-300 to-violet-400 bg-clip-text text-transparent">
                  publish-ready reels.
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                VoxaReel conducts thoughtful, context-aware AI video interviews
                directly in the browser and autonomously edits webcam footage into
                four polished 9:16 vertical styles — no timeline editor required.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  href="/interview"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-500 hover:to-violet-500"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.03] px-6 py-3 text-sm font-semibold text-slate-100 transition hover:border-white/30 hover:bg-white/[0.07]"
                >
                  Explore Dashboard
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-400">
                <span>1080×1920 MP4 Output</span>
                <span aria-hidden="true">·</span>
                <span>FFmpeg Rendering Engine</span>
                <span aria-hidden="true">·</span>
                <span>4 Distinct Editing Styles</span>
              </div>
            </div>

            {/* 9:16 Example Preview Frame */}
            <div className="flex justify-center lg:col-span-5 lg:justify-end">
              <div className="glass-panel relative w-full max-w-[300px] overflow-hidden rounded-[2rem] p-3">
                <div className="relative aspect-[9/16] overflow-hidden rounded-[1.5rem] bg-gradient-to-b from-blue-900/50 via-[#0b1022] to-violet-950/70 p-4">
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-40 bg-[radial-gradient(circle_at_50%_0%,rgba(96,165,250,0.35),transparent_70%)]"
                  />
                  <div className="relative flex h-full flex-col justify-between">
                    <div className="flex items-center justify-between">
                      <span className="rounded-full border border-cyan-400/30 bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-cyan-200">
                        The Hook · Preview
                      </span>
                      <span className="rounded-full bg-black/50 px-2 py-0.5 font-mono text-[10px] text-slate-200">
                        0:18
                      </span>
                    </div>

                    <div className="my-auto flex flex-col items-center text-center">
                      <div className="flex h-20 w-20 items-center justify-center rounded-full border border-white/20 bg-white/10 backdrop-blur">
                        <Video className="h-8 w-8 text-blue-200" aria-hidden="true" />
                      </div>
                      <p className="mt-4 text-xs font-medium text-slate-200">
                        Sample Vertical Frame
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        Blurred fill + centered speaker crop
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <div className="rounded-xl border border-white/15 bg-black/65 p-3 backdrop-blur-md">
                        <p className="text-center text-xs font-semibold leading-snug text-white">
                          “We cut testimonial turnaround from{" "}
                          <span className="text-cyan-300">weeks to minutes.</span>”
                        </p>
                      </div>
                      <div className="h-1 overflow-hidden rounded-full bg-white/15">
                        <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-blue-400 to-violet-400" />
                      </div>
                    </div>
                  </div>
                </div>
                <p className="mt-2.5 text-center text-[11px] text-slate-400">
                  UI layout preview — live FFmpeg renders connect in Phase 6
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section
          id="how-it-works"
          className="border-t border-white/10 bg-white/[0.015] py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-widest text-blue-300">
                Workflow
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
                How the autonomous pipeline works
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
                Every stage is modular, observable, and backed by explicit job
                state so nothing feels like a black box.
              </p>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {HOW_IT_WORKS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="glass-panel rounded-2xl p-6"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-400/25 bg-blue-500/10 text-blue-300">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="font-mono text-xs text-slate-400">
                        STEP {item.step}
                      </span>
                    </div>
                    <h3 className="mt-5 text-lg font-semibold text-white">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="border-t border-white/10 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-widest text-violet-300">
                Engineering
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
                Built for real video output, not gimmicks
              </h2>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.title}
                    className="glass-panel rounded-2xl p-6"
                  >
                    <Icon
                      className="h-5 w-5 text-blue-300"
                      aria-hidden="true"
                    />
                    <h3 className="mt-4 text-base font-semibold text-white">
                      {feature.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">
                      {feature.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Four Reel Styles */}
        <section
          id="styles"
          className="border-t border-white/10 bg-white/[0.015] py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-cyan-300">
                  Multi-Reel Engine
                </p>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
                  One interview, four editing strategies
                </h2>
              </div>
              <Link
                href="/reels"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-300 hover:text-blue-200"
              >
                Open Reel Gallery
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {DEMO_REELS.map((reel) => (
                <div
                  key={reel.id}
                  className="glass-panel glass-panel-hover flex flex-col rounded-2xl p-5"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${reel.badgeClass}`}
                    >
                      {reel.title}
                    </span>
                    <span className="font-mono text-xs text-slate-400">
                      {reel.durationLabel}
                    </span>
                  </div>
                  <p className="mt-4 text-sm font-medium text-white">
                    {reel.tagline}
                  </p>
                  <p className="mt-2 flex-1 text-xs leading-relaxed text-slate-300">
                    {reel.strategy}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="border-t border-white/10 py-20">
          <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
            <div className="glass-panel rounded-3xl p-8 sm:p-12">
              <h2 className="text-3xl font-bold tracking-tight text-white">
                Ready to run your first AI interview?
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm text-slate-300 sm:text-base">
                Test the business context form, live browser webcam preview, and
                full testimonial studio workflow right now.
              </p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <Link
                  href="/interview"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white transition hover:from-blue-500 hover:to-violet-500"
                >
                  Launch Interview Studio
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/settings"
                  className="rounded-xl border border-white/15 px-6 py-3 text-sm font-semibold text-slate-200 transition hover:border-white/30 hover:text-white"
                >
                  Check API Status
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-slate-400 sm:flex-row sm:px-6">
          <p>VoxaReel — AI-Native Autonomous Testimonial System</p>
          <div className="flex flex-wrap gap-5">
            <Link href="/dashboard" className="hover:text-white">
              Dashboard
            </Link>
            <Link href="/interview" className="hover:text-white">
              Interview
            </Link>
            <Link href="/reels" className="hover:text-white">
              Reels
            </Link>
            <Link href="/settings" className="hover:text-white">
              Settings
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
