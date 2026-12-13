"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { BrandIcon } from "@/components/platform-icon";

type State = { connected: boolean; demo?: boolean; url?: string; channels?: { name: string; identifier: string; picture?: string }[] };

// The Postiz row in Settings: the demo by default, or the account's own Postiz with its API key.
export function PostizConnect() {
  const router = useRouter();
  const [state, setState] = useState<State | null>(null);
  const [form, setForm] = useState(false);
  const [key, setKey] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/settings/postiz")
      .then((r) => r.json())
      .then(setState)
      .catch(() => setState({ connected: false }));
  }, []);

  async function send(method: "PUT" | "DELETE") {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/settings/postiz", { method, headers: { "Content-Type": "application/json" }, body: method === "PUT" ? JSON.stringify({ key, url }) : undefined });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      setState(data);
      setForm(false);
      setKey("");
      toast.success(method === "PUT" ? "Postiz connected" : "Back to the Postiz demo");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 p-5">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-md border bg-background">
              <BrandIcon id="postiz" className="size-4" />
            </span>
            <span className="font-medium">Postiz</span>
            {state && <Badge variant={state.connected ? "default" : "secondary"}>{state.connected ? "Your account" : "Demo"}</Badge>}
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {state?.connected
              ? "Drafts, scheduled posts and the auto-schedule agent go to your own Postiz, with the post's image."
              : "Drafts, scheduling and publishing for X and LinkedIn, simulated. Connect your own Postiz to post for real."}
          </p>
        </div>
        {!state ? (
          <Skeleton className="h-9 w-36" />
        ) : state.demo ? (
          <span className="text-sm text-muted-foreground">Create an account to connect</span>
        ) : state.connected ? (
          <Button variant="outline" size="sm" onClick={() => send("DELETE")} disabled={busy}>
            Disconnect
          </Button>
        ) : (
          !form && (
            <Button size="sm" onClick={() => setForm(true)}>
              Connect your Postiz
            </Button>
          )
        )}
      </div>
      {state?.connected && !!state.channels?.length && (
        <ul className="flex flex-wrap gap-2">
          {state.channels.map((c) => (
            <li key={c.name + c.identifier} className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs">
              <BrandIcon id={c.identifier === "x" ? "x" : "linkedin"} className="size-3.5" /> {c.name}
              <Check className="size-3 text-brand" />
            </li>
          ))}
        </ul>
      )}
      {form && (
        <form
          className="grid gap-3 rounded-xl border bg-muted/30 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            send("PUT");
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="postiz-key">API key</Label>
            <Input id="postiz-key" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="From Postiz: Settings, Public API" disabled={busy} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="postiz-url">
              Self-hosted address <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Input id="postiz-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://postiz.example.com/api/public/v1" disabled={busy} />
            <p className="text-xs text-muted-foreground">Leave empty for Postiz Cloud. Orbio checks the key with Postiz and keeps it on the server.</p>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={busy || key.trim().length < 8}>
              {busy && <Loader2 className="animate-spin" />} Connect
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setForm(false)} disabled={busy}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
