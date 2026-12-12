"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { DEPTHS, type Depth } from "@/lib/types";

const EXAMPLE = {
  productUrl: "https://www.olostep.com/",
  docsUrl: "https://docs.olostep.com/features/answers",
  feature: "Answers API: ask a question, get a sourced answer in the JSON shape you want",
  buyer: "Developers building AI agents that need live, sourced web answers",
};

type Form = typeof EXAMPLE;

export function NewRunForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [form, setForm] = useState<Form>({
    productUrl: params.get("productUrl") ?? "",
    docsUrl: params.get("docsUrl") ?? "",
    feature: params.get("feature") ?? "",
    buyer: params.get("buyer") ?? "",
  });
  const [depth, setDepth] = useState<Depth>(() => {
    const d = params.get("depth");
    return d === "quick" || d === "deep" ? d : "standard";
  });
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm({ ...form, [k]: e.target.value });
    if (errors[k]) setErrors({ ...errors, [k]: undefined });
  };

  function validate() {
    const e: typeof errors = {};
    const url = /^https?:\/\/\S+\.\S+/;
    if (!url.test(form.productUrl)) e.productUrl = "Enter a full web address, starting with https://";
    if (form.docsUrl && !url.test(form.docsUrl)) e.docsUrl = "Enter a full web address, or leave this empty";
    if (form.feature.trim().length < 10) e.feature = "Describe the feature in a sentence";
    if (form.buyer.trim().length < 5) e.buyer = "Say who buys it";
    setErrors(e);
    return !Object.keys(e).length;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, depth }),
      });
      const data = await res.json();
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
        {hint("productUrl", "Olostep reads this page to learn what the product does.")}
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
        {hint("feature", "One feature per run gives sharper stories.")}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="buyer">Who buys it</Label>
        <Input placeholder="e.g. Solo founders running Shopify stores" {...field("buyer")} />
        {hint("buyer", "The searches look for these people describing their problem.")}
      </div>
      <fieldset className="grid gap-2" disabled={busy}>
        <legend className="mb-2 text-sm font-medium">How deep to go</legend>
        <div role="radiogroup" className="grid gap-2 sm:grid-cols-3">
          {(Object.keys(DEPTHS) as Depth[]).map((k, i) => {
            const d = DEPTHS[k];
            const on = depth === k;
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setDepth(k)}
                className={cn(
                  "grid content-start gap-2 rounded-xl border p-3 text-left transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                  on ? "border-brand bg-brand-soft" : "hover:bg-muted/50",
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
          {DEPTHS[depth].threads ? `, up to ${DEPTHS[depth].threads} threads read in full` : ""} · about {DEPTHS[depth].minutes} min ·{" "}
          {DEPTHS[depth].credits} Olostep credits
        </p>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3 border-t pt-6">
        <Button type="submit" disabled={busy} className="transition-transform active:scale-[0.97]">
          {busy && <Loader2 className="animate-spin" />}
          {busy ? "Starting research" : "Start research"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => { setForm(EXAMPLE); setErrors({}); }} disabled={busy}>
          <Sparkles /> Use the Olostep example
        </Button>
      </div>
    </form>
  );
}
