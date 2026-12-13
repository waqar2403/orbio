"use client";

import { BrandIcon } from "@/components/platform-icon";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { TONES, type Net, type ToneChoice, type TonePreset } from "@/lib/types";

const PRESETS = Object.keys(TONES) as TonePreset[];
const NET_NAME: Record<Net, string> = { x: "X", linkedin: "LinkedIn" };

// One row per network: preset chips, and a short text field when the tone is custom.
export function TonePicker({ value, onChange, disabled }: { value: Record<Net, ToneChoice>; onChange: (v: Record<Net, ToneChoice>) => void; disabled?: boolean }) {
  return (
    <div className="grid gap-px overflow-hidden rounded-xl border bg-border">
      {(["x", "linkedin"] as Net[]).map((net) => {
        const t = value[net];
        const set = (next: ToneChoice) => onChange({ ...value, [net]: next });
        return (
          <div key={net} className="grid gap-2 bg-background p-3 sm:grid-cols-[7rem_1fr] sm:items-start sm:gap-4">
            <div className="flex items-center gap-2 pt-1.5 text-sm font-medium">
              <BrandIcon id={net} className="size-3.5" /> {NET_NAME[net]}
            </div>
            <div className="grid gap-2">
              <div role="radiogroup" aria-label={`Tone for ${NET_NAME[net]}`} className="flex flex-wrap gap-1.5">
                {PRESETS.map((p) => {
                  const on = t.preset === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      disabled={disabled}
                      title={TONES[p].blurb}
                      onClick={() => set(p === "custom" ? { preset: "custom", custom: t.custom ?? "" } : { preset: p })}
                      className={cn(
                        "inline-flex min-h-9 items-center rounded-full border px-3 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50",
                        on ? "border-brand bg-brand-soft font-medium text-brand-ink" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                      )}
                    >
                      {TONES[p].label}
                    </button>
                  );
                })}
              </div>
              {t.preset === "custom" ? (
                <Input
                  value={t.custom ?? ""}
                  maxLength={200}
                  disabled={disabled}
                  onChange={(e) => set({ preset: "custom", custom: e.target.value })}
                  placeholder="e.g. Dry humor, short sentences, no buzzwords"
                  aria-label={`Describe the tone for ${NET_NAME[net]}`}
                  aria-invalid={!t.custom?.trim() || undefined}
                />
              ) : (
                <p className="text-xs text-muted-foreground">{TONES[t.preset].blurb}</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export const tonesReady = (v: Record<Net, ToneChoice>) => (["x", "linkedin"] as Net[]).every((n) => v[n].preset !== "custom" || !!v[n].custom?.trim());
