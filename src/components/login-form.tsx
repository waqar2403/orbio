"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OrbioMark } from "./brand";
import { ProvidedNotice } from "./provided-notice";

type Mode = "login" | "signup";

const noop = () => () => {};

// Where to go after signing in. Read at click time, not while rendering, so the form is part of
// the page's HTML and shows before the JavaScript arrives.
function target() {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

export function LoginForm() {
  const router = useRouter();
  // The email form waits for the JavaScript; the demo button works without it.
  const ready = useSyncExternalStore(noop, () => true, () => false);
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"form" | "demo" | null>(null);

  async function send(path: string, body?: object) {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
    router.replace(target());
    router.refresh();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) return setError("Enter your email and password.");
    if (mode === "signup" && password.length < 8) return setError("Use at least 8 characters for your password.");
    setBusy("form");
    try {
      await send(`/api/auth/${mode}`, { email, password });
    } catch (err) {
      setError((err as Error).message);
      setBusy(null);
    }
  }

  async function demo(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy("demo");
    try {
      await send("/api/auth/demo");
    } catch (err) {
      toast.error((err as Error).message);
      setBusy(null);
    }
  }

  const signup = mode === "signup";
  return (
    <div className="grid gap-6">
      <div className="grid gap-1 text-center">
        <h1 className="text-xl font-semibold tracking-tight">{signup ? "Create your account" : "Log in to Orbio"}</h1>
        <p className="text-sm text-muted-foreground">{signup ? "Your research and posts, in one place." : "Welcome back."}</p>
      </div>

      {/* A plain form: before the JavaScript loads, the browser posts it and the server signs in and redirects. */}
      <form action="/api/auth/demo" method="post" onSubmit={demo}>
        <button
          type="submit"
          disabled={!!busy}
          className="group flex min-h-14 items-center gap-3 rounded-xl border border-brand/30 bg-brand-soft px-4 py-3 text-left transition-colors hover:border-brand/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60"
        >
          <OrbioMark className="size-8 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-brand-ink">Try the demo account</span>
            <span className="block text-xs text-muted-foreground">One click, no sign up. See real research and posts.</span>
          </span>
          {busy === "demo" ? <Loader2 className="size-4 animate-spin text-brand" /> : <ArrowRight className="size-4 text-brand transition-transform group-hover:translate-x-0.5" />}
        </button>
      </form>

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        or use your email
        <span className="h-px flex-1 bg-border" />
      </div>

      {signup && <ProvidedNotice compact className="text-[13px]" />}

      <form onSubmit={submit} method="post" noValidate className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={!ready || !!busy} placeholder="you@company.com" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete={signup ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={!ready || !!busy}
            aria-describedby={signup ? "password-hint" : undefined}
          />
          {signup && (
            <p id="password-hint" className="text-xs text-muted-foreground">
              At least 8 characters.
            </p>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={!ready || !!busy} className="h-10 transition-transform active:scale-[0.97]">
          {busy === "form" && <Loader2 className="animate-spin" />}
          {signup ? "Create account" : "Log in"}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        {signup ? "Already have an account?" : "New to Orbio?"}{" "}
        <button
          type="button"
          onClick={() => {
            setMode(signup ? "login" : "signup");
            setError("");
          }}
          className="font-medium text-brand hover:underline focus-visible:underline focus-visible:outline-none"
        >
          {signup ? "Log in" : "Create an account"}
        </button>
      </p>
    </div>
  );
}
