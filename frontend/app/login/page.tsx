"use client";

import { AlertCircle, CheckCircle2, Loader2, LogIn, Sparkles, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";

export default function LoginPage() {
  const router = useRouter();
  const auth = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (!auth.loading && auth.user) {
      router.replace("/dashboard");
    }
  }, [auth.loading, auth.user, router]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      if (mode === "signin") {
        await auth.signIn(email.trim(), password);
        router.push("/dashboard");
      } else {
        const res = await auth.signUp(email.trim(), password);
        if (res.session) {
          router.push("/dashboard");
        } else {
          setInfo(
            "Account created! Check your email to confirm your address, then sign in. (Or disable 'Confirm email' in Supabase Auth settings for instant local testing.)"
          );
          setMode("signin");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <Link href="/" className="mb-6 flex items-center gap-2.5 text-white">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 shadow-lg shadow-blue-500/25">
          <Sparkles className="h-4.5 w-4.5 text-white" aria-hidden="true" />
        </span>
        <span className="text-lg font-semibold tracking-tight">VoxaReel</span>
      </Link>

      <div className="glass-panel w-full max-w-md rounded-2xl p-6 sm:p-8">
        <div className="mb-5 grid grid-cols-2 rounded-xl border border-white/10 bg-white/[0.03] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError(null);
            }}
            className={`rounded-lg py-2 transition ${
              mode === "signin" ? "bg-blue-600 text-white" : "text-slate-300 hover:text-white"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
            }}
            className={`rounded-lg py-2 transition ${
              mode === "signup" ? "bg-violet-600 text-white" : "text-slate-300 hover:text-white"
            }`}
          >
            Create Account
          </button>
        </div>

        <h1 className="text-xl font-bold text-white">
          {mode === "signin" ? "Sign in to your studio" : "Create your account"}
        </h1>
        <p className="mt-1 text-xs text-slate-300">
          Your interviews, recordings, and rendered 9:16 reels are private to your account.
        </p>

        {!auth.configured && (
          <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-100">
            Supabase browser keys are missing in <code>frontend/.env.local</code>.
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-white">
              Email address
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field-control mt-1.5"
            />
            <p className="field-error">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Enter a valid email address.
            </p>
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-white">
              Password
            </label>
            <span className="mt-0.5 block text-[11px] text-slate-400">
              Minimum 6 characters.
            </span>
            <input
              id="password"
              type="password"
              required
              minLength={6}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field-control mt-1.5"
            />
            <p className="field-error">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Password must be at least 6 characters.
            </p>
          </div>

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-xs text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}

          {info && (
            <p role="status" className="flex items-start gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-100">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {info}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !auth.configured}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:from-blue-500 hover:to-violet-500 disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : mode === "signin" ? (
              <LogIn className="h-4 w-4" aria-hidden="true" />
            ) : (
              <UserPlus className="h-4 w-4" aria-hidden="true" />
            )}
            {mode === "signin" ? "Sign In" : "Create Account"}
          </button>
        </form>

        <div className="mt-5 text-center text-xs text-slate-400">
          <Link href="/dashboard" className="hover:text-white">
            Continue viewing UI preview without signing in →
          </Link>
        </div>
      </div>
    </main>
  );
}
