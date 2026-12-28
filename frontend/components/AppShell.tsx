"use client";

import {
  Activity,
  Clapperboard,
  FileVideo2,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Mic,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";

const APP_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/interview", label: "AI Interview", icon: Mic },
  { href: "/review", label: "Review", icon: FileVideo2 },
  { href: "/processing", label: "Processing", icon: Activity },
  { href: "/reels", label: "Final Reels", icon: Clapperboard },
  { href: "/settings", label: "Settings", icon: Settings },
];

interface AppShellProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({ title, subtitle, actions, children }: AppShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const auth = useAuth();

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-white/10 bg-[#060913]/85 px-4 py-5 backdrop-blur-xl lg:flex">
        <Link href="/" className="mb-8 flex items-center gap-2.5 px-2 text-white">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-violet-600 shadow-lg shadow-blue-500/25">
            <Sparkles className="h-4 w-4 text-white" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold tracking-tight">VoxaReel</p>
            <p className="text-[11px] text-slate-400">Testimonial Studio</p>
          </div>
        </Link>

        <nav aria-label="Workspace" className="flex flex-1 flex-col gap-1">
          {APP_NAV.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href === "/reels" && pathname === "/reel");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "border border-blue-400/30 bg-blue-500/15 text-white shadow-inner shadow-blue-500/10"
                    : "border border-transparent text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${active ? "text-blue-300" : "text-slate-400"}`}
                  aria-hidden="true"
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-6 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-slate-300">
          {auth.user ? (
            <>
              <p className="font-medium text-emerald-300">Signed in</p>
              <p className="mt-0.5 truncate text-[11px] text-slate-300" title={auth.user.email ?? ""}>
                {auth.user.email}
              </p>
              <button
                type="button"
                onClick={() => void auth.signOut()}
                className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:bg-white/10"
              >
                <LogOut className="h-3 w-3" aria-hidden="true" />
                Sign Out
              </button>
            </>
          ) : (
            <>
              <p className="font-medium text-white">Sign in for live AI</p>
              <p className="mt-1 leading-relaxed text-slate-400">
                Connect Supabase Auth to run real Gemini interviews & FFmpeg renders.
              </p>
              <Link
                href="/login"
                className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-blue-500"
              >
                <LogIn className="h-3 w-3" aria-hidden="true" />
                Sign In / Sign Up
              </Link>
            </>
          )}
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-white/10 bg-[#060913]/90 px-4 py-3 backdrop-blur-xl lg:hidden">
        <Link href="/" className="flex items-center gap-2 text-white">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-violet-600">
            <Sparkles className="h-3.5 w-3.5 text-white" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold">VoxaReel</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? "Close workspace menu" : "Open workspace menu"}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-slate-200"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </header>

      {mobileOpen && (
        <nav
          aria-label="Mobile workspace"
          className="border-b border-white/10 bg-[#070a14] px-4 py-3 lg:hidden"
        >
          <div className="grid grid-cols-2 gap-2">
            {APP_NAV.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${
                    active
                      ? "bg-blue-500/20 text-white"
                      : "text-slate-300 hover:bg-white/5"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {/* Main Content */}
      <main className="flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
                  {subtitle}
                </p>
              )}
            </div>
            {actions && <div className="flex shrink-0 flex-wrap gap-2.5">{actions}</div>}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
