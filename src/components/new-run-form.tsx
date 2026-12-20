"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Check, Globe, Loader2, Minus, Plus, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { ProvidedNotice } from "./provided-notice";
import { classifyLink, LINK_KIND } from "@/lib/links";
import { ALL_SOURCES, DEFAULT_TONES, DEPTHS, MAX_LINKS, PLATFORM_LABEL, POST_COUNT, SOURCE_GROUPS, type Depth, type Net, type Platform, type ToneChoice } from "@/lib/types";
import { BrandIcon, PlatformIcon } from "./platform-icon";
import { TonePicker, tonesReady } from "./tone-picker";

const EXAMPLE = {
  productUrl: "https://www.olostep.com/",
  docsUrl: "https://docs.olostep.com/features/answers",
  feature: "Answers API: ask a question, get a sourced answer in the JSON shape you want",
  buyer: "Developers building AI agents that need live, sourced web answers",
};

type Form = typeof EXAMPLE;

const ALL_DEPTHS = Object.keys(DEPTHS) as Depth[];

// `depths` are the ones this host has time to finish. The others stay visible but can't be picked.
export function NewRunForm({ trial, depths = ALL_DEPTHS, defaultDepth = "standard" }: { trial?: { limit: number; left: number }; depths?: Depth[]; defaultDepth?: Depth }) {
  const router = useRouter();
  const [left, setLeft] = useState(trial?.left);
  const usedUp = left !== undefined && left <= 0;
  const params = useSearchParams();
  const [form, setForm] = useState<Form>({
    productUrl: params.get("productUrl") ?? "",
    docsUrl: params.get("docsUrl") ?? "",
    feature: params.get("feature") ?? "",
    buyer: params.get("buyer") ?? "",
  });
  const [depth, setDepth] = useState<Depth>(() => {
    const d = params.get("depth") as Depth;
    return depths.includes(d) ? d : defaultDepth;
  });
  const [sources, setSources] = useState<Platform[]>(() => {
    const picked = (params.get("sources") ?? "").split(",").filter((s): s is Platform => ALL_SOURCES.includes(s as Platform));
    return picked.length >= 2 ? picked : ALL_SOURCES;
  });
  const toggleSource = (p: Platform) => setSources((s) => (s.includes(p) ? (s.length > 2 ? s.filter((x) => x !== p) : s) : ALL_SOURCES.filter((x) => s.includes(x) || x === p)));
  const [links, setLinks] = useState<string[]>([]);
  const [linkDraft, setLinkDraft] = useState("");
  const [linkError, setLinkError] = useState("");
  // Posts per network. A run link can set both ("posts") or each one ("xPosts", "linkedinPosts").
  const [counts, setCounts] = useState<Record<Net, number>>(() => {
    const read = (key: string, fallback: number) => {
      const raw = params.get(key);
      const n = Number(raw);
      return raw !== null && Number.isInteger(n) && n >= 0 && n <= POST_COUNT.max ? n : fallback;
    };
    const both = read("posts", POST_COUNT.default) || POST_COUNT.default;
    const picked = { x: read("xPosts", both), linkedin: read("linkedinPosts", both) };
    return picked.x + picked.linkedin > 0 ? picked : { x: both, linkedin: both };
  });
  const setCount = (net: Net, n: number) => setCounts((c) => ({ ...c, [net]: Math.min(POST_COUNT.max, Math.max(0, n)) }));
  const [tones, setTones] = useState<Record<Net, ToneChoice>>(DEFAULT_TONES);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm({ ...form, [k]: e.target.value });
    if (errors[k]) setErrors({ ...errors, [k]: undefined });
  };

  // Add what's typed in the link field. Returns false if it isn't a usable address.
  function addLink() {
    const raw = linkDraft.trim();
    if (!raw) return true;
    const link = classifyLink(/^https?:\/\//.test(raw) ? raw : `https://${raw}`);
    if (!link) {
      setLinkError("Enter a full web address, like https://example.com/forum");
      return false;
    }
    if (links.includes(link.url)) {
      setLinkError("You already added this one");
      return false;
    }
    if (links.length >= MAX_LINKS) {
      setLinkError(`You can add up to ${MAX_LINKS}`);
      return false;
    }
    setLinks([...links, link.url]);
    setLinkDraft("");
    setLinkError("");
    return true;
  }

  function validate() {
    const e: typeof errors = {};
    const url = /^https?:\/\/\S+\.\S+/;
    if (!url.test(form.productUrl)) e.productUrl = "Enter a full web address, starting with https://";
    if (form.docsUrl && !url.test(form.docsUrl)) e.docsUrl = "Enter a full web address, or leave this empty";
    if (form.feature.trim().length < 10) e.feature = "Describe the feature in a sentence";
    if (form.buyer.trim().length < 5) e.buyer = "Say who buys it";
    setErrors(e);
    const linkOk = addLink();
    if (!tonesReady(tones)) toast.error("Describe your custom tone in a few words");
    return !Object.keys(e).length && linkOk && tonesReady(tones);
  }

  // The typed link counts even if the person didn't press Add.
  const pendingLinks = () => {
    const typed = linkDraft.trim() && classifyLink(/^https?:\/\//.test(linkDraft.trim()) ? linkDraft.trim() : `https://${linkDraft.trim()}`);
    return typed && !links.includes(typed.url) ? [...links, typed.url] : links;
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, depth, sources, links: pendingLinks(), postCounts: counts, tones }),
      });
      const data = await res.json();
      if (data.limit) setLeft(0);
      if (!res.ok) throw new Error(data.error ?? "Couldn't start the run");
      router.push(`/runs/${data.id}`);
    } catch (err) {
      toast.error((err as Error).message);
      setBusy(false);
    }
  }

  const field = (k: keyof Form) => ({
    id: k,
    value: form[k],
    onChange: set(k),
    "aria-invalid": !!errors[k] || undefined,
    "aria-describedby": errors[k] ? `${k}-error` : `${k}-hint`,
    disabled: busy,
  });
  const hint = (k: keyof Form, children: React.ReactNode) =>
    errors[k] ? (
      <p id={`${k}-error`} className="text-sm text-destructive">{errors[k]}</p>
    ) : (
      <p id={`${k}-hint`} className="text-sm text-muted-foreground">{children}</p>
    );

  return (
    <form onSubmit={submit} noValidate className="grid gap-6">
      <div className="grid gap-2">
        <Label htmlFor="productUrl">Product website</Label>
        <Input type="url" placeholder="https://yourstartup.com" autoComplete="url" {...field("productUrl")} />
        {hint("productUrl", "Choose the page that best describes your product.")}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="docsUrl">
          Feature page or docs <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input type="url" placeholder="https://docs.yourstartup.com/feature" {...field("docsUrl")} />
        {hint("docsUrl", "Facts from this page back up what the posts claim.")}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="feature">Feature to promote</Label>
        <Textarea rows={3} placeholder="What it does, in one or two sentences" {...field("feature")} />
        {hint("feature", "One feature per run gives sharper posts.")}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="buyer">Who buys it</Label>
        <Input placeholder="e.g. Solo founders running Shopify stores" {...field("buyer")} />
        {hint("buyer", "The searches look for these people describing their problem.")}
      </div>
      <fieldset className="grid gap-2" disabled={busy}>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <legend className="text-sm font-medium">Where to look</legend>
          {sources.length < ALL_SOURCES.length && (
            <button type="button" onClick={() => setSources(ALL_SOURCES)} className="text-sm text-brand hover:underline focus-visible:underline focus-visible:outline-none">
              Select all
            </button>
          )}
        </div>
        <div className="grid gap-px overflow-hidden rounded-xl border bg-border">
          {SOURCE_GROUPS.map((g) => (
            <div key={g.label} className="grid gap-2 bg-background p-3 sm:grid-cols-[11rem_1fr] sm:items-center sm:gap-4">
              <div className="min-w-0">
                <div className="text-sm font-medium">{g.label}</div>
                <div className="text-xs leading-snug text-muted-foreground">{g.hint}</div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {g.platforms.map((p) => {
                  const on = sources.includes(p);
                  const last = on && sources.length <= 2;
                  return (
                    <button
                      key={p}
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      aria-disabled={last || undefined}
                      title={last ? "Keep at least 2 places" : undefined}
                      onClick={() => toggleSource(p)}
                      className={cn(
                        "inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                        on ? "border-brand bg-brand-soft text-brand-ink" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                      )}
                    >
                      <PlatformIcon platform={p} className={cn("size-4", !on && "opacity-50 grayscale")} />
                      {PLATFORM_LABEL[p]}
                      {on && <Check className="size-3.5" aria-hidden />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          {sources.length === ALL_SOURCES.length ? `All ${ALL_SOURCES.length} sources.` : `${sources.length} of ${ALL_SOURCES.length} sources.`} The same number of searches is shared across the
          places you pick.
        </p>
      </fieldset>
      <fieldset className="grid gap-2" disabled={busy}>
        <legend className="mb-2 text-sm font-medium">
          Your own sources <span className="font-normal text-muted-foreground">(optional)</span>
        </legend>
        <div className="flex gap-2">
          <Input
            id="link"
            type="url"
            inputMode="url"
            value={linkDraft}
            placeholder="A forum, a community, a GitHub repo or a page"
            onChange={(e) => {
              setLinkDraft(e.target.value);
              if (linkError) setLinkError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addLink();
              }
            }}
            aria-label="Add a source by its web address"
            aria-invalid={!!linkError || undefined}
            aria-describedby="link-hint"
            disabled={busy || links.length >= MAX_LINKS}
          />
          <Button type="button" variant="outline" onClick={addLink} disabled={busy || !linkDraft.trim() || links.length >= MAX_LINKS}>
            <Plus /> Add
          </Button>
        </div>
        {links.length > 0 && (
          <ul className="grid gap-1.5" aria-label="Your sources">
            {links.map((l) => {
              const link = classifyLink(l)!;
              return (
                <li key={l} className="flex min-h-11 items-center gap-3 rounded-lg border px-3 py-1.5">
                  {link.kind === "repo" ? <BrandIcon id="github" className="size-4 shrink-0" /> : <Globe className="size-4 shrink-0 text-muted-foreground" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{l.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</span>
                    <span className="block text-xs text-muted-foreground">{LINK_KIND[link.kind]}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setLinks(links.filter((x) => x !== l))}
                    className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                    aria-label={`Remove ${link.host}`}
                  >
                    <X className="size-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {linkError ? (
          <p id="link-hint" className="text-sm text-destructive">{linkError}</p>
        ) : (
          <p id="link-hint" className="text-sm text-muted-foreground">
            A page is read in full. A whole site is searched for the problem. Up to {MAX_LINKS}.
          </p>
        )}
      </fieldset>
      <fieldset className="grid gap-2" disabled={busy}>
        <legend className="mb-2 text-sm font-medium">How deep to go</legend>
        <div role="radiogroup" className="grid gap-2 sm:grid-cols-3">
          {ALL_DEPTHS.map((k, i) => {
            const d = DEPTHS[k];
            const on = depth === k;
            const off = !depths.includes(k);
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={off}
                onClick={() => setDepth(k)}
                className={cn(
                  "grid content-start gap-2 rounded-xl border p-3 text-left transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                  off ? "cursor-not-allowed opacity-50" : on ? "border-brand bg-brand-soft" : "hover:bg-muted/50",
                )}
              >
                <span className="flex items-center justify-between">
                  <span className="text-sm font-medium">{d.label}</span>
                  <span className="grid grid-cols-3 gap-[3px]" aria-hidden>
                    {[0, 1, 2].map((j) => (
                      <span key={j} className={cn("size-[6px] rounded-full", j <= i ? "bg-brand" : "bg-border")} />
                    ))}
                  </span>
                </span>
                <span className="text-xs leading-snug text-muted-foreground">{d.blurb}</span>
              </button>
            );
          })}
        </div>
        <p className="text-sm text-muted-foreground">
          {DEPTHS[depth].queries + DEPTHS[depth].followUp} searches
          {DEPTHS[depth].threads ? `, up to ${DEPTHS[depth].threads} threads read in full` : ""} · about {DEPTHS[depth].minutes} min
          {depths.length < ALL_DEPTHS.length && `. ${ALL_DEPTHS.filter((k) => !depths.includes(k)).map((k) => DEPTHS[k].label).join(" and ")} runs are off for now.`}
        </p>
        <ProvidedNotice compact />
      </fieldset>
      <fieldset className="grid gap-2" disabled={busy}>
        <legend className="mb-2 text-sm font-medium">How many posts</legend>
        <div className="flex flex-wrap gap-3">
          {(["x", "linkedin"] as const).map((net) => {
            const other = net === "x" ? counts.linkedin : counts.x;
            return (
              <div key={net} className="flex items-center gap-3 rounded-xl border bg-card py-1 pr-1 pl-3">
                <span className="inline-flex w-20 items-center gap-1.5 text-sm font-medium">
                  <BrandIcon id={net} className="size-3.5" />
                  {net === "x" ? "X" : "LinkedIn"}
                </span>
                <div className="inline-flex items-center rounded-full border">
                  <button
                    type="button"
                    onClick={() => setCount(net, counts[net] - 1)}
                    disabled={busy || counts[net] <= 0 || (counts[net] <= 1 && other === 0)}
                    className="grid size-11 place-items-center rounded-full text-muted-foreground hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-40"
                    aria-label={`Fewer ${net === "x" ? "X" : "LinkedIn"} posts`}
                  >
                    <Minus className="size-4" />
                  </button>
                  <output aria-live="polite" aria-label={`${net === "x" ? "X" : "LinkedIn"} posts`} className="w-8 text-center font-data text-lg font-black text-brand tabular-nums">
                    {counts[net]}
                  </output>
                  <button
                    type="button"
                    onClick={() => setCount(net, counts[net] + 1)}
                    disabled={busy || counts[net] >= POST_COUNT.max}
                    className="grid size-11 place-items-center rounded-full text-muted-foreground hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-40"
                    aria-label={`More ${net === "x" ? "X" : "LinkedIn"} posts`}
                  >
                    <Plus className="size-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <p className="text-sm text-muted-foreground">
          Each post comes with its own image, carousel and video. Every post is checked before you see it, and one that falls short is written again.
        </p>
      </fieldset>
      <fieldset className="grid gap-2" disabled={busy}>
        <legend className="mb-2 text-sm font-medium">Tone</legend>
        <TonePicker value={tones} onChange={setTones} disabled={busy} />
      </fieldset>
      <div className="flex flex-wrap items-center gap-3 border-t pt-6">
        <Button type="submit" disabled={busy || usedUp} className="transition-transform active:scale-[0.97]">
          {busy && <Loader2 className="animate-spin" />}
          {busy ? "Starting research" : "Start research"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => { setForm(EXAMPLE); setErrors({}); }} disabled={busy}>
          <Sparkles /> Use the Olostep example
        </Button>
        {trial && (
          <p className="basis-full text-sm text-muted-foreground" aria-live="polite">
            {usedUp
              ? `You've used ${trial.limit === 2 ? "both" : "all"} free research runs on this device.`
              : `${left} of ${trial.limit} free research runs left on this device.`}
          </p>
        )}
      </div>
    </form>
  );
}
