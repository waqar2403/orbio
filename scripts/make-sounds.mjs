// Makes Orbio's three demo soundtracks with ffmpeg's tone generator: no samples, no licences.
// Run with: node scripts/make-sounds.mjs   (needs ffmpeg)
// Writes public/sounds/calm.m4a, pulse.m4a and bright.m4a, 32 seconds each.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OUT = path.join("public", "sounds");
const SECONDS = 32;
fs.mkdirSync(OUT, { recursive: true });

// Picks a value by index: pick("k", [a, b, c]) gives a when k is 0, b when 1, otherwise c.
const pick = (idx, values) => values.slice(0, -1).reduceRight((rest, v, i) => `if(eq(${idx},${i}),${v},${rest})`, String(values.at(-1)));

// A soft pad that crossfades between chords. Two layers, offset by half a chord, each fading to
// silence exactly when its chord changes, so the switch never clicks and the level stays even.
function pad(chords, length, amp) {
  const n = chords.length;
  const layer = (shift, window) =>
    chords[0]
      .map((_, v) => {
        const f = pick(`mod(floor((t+${shift})/${length}),${n})`, chords.map((c) => c[v]));
        return `${window}*(sin(2*PI*${f}*t)+sin(2*PI*${f}*1.004*t))`;
      })
      .join("+");
  const x = `PI*mod(t,${length})/${length}`;
  return `${amp}*(${layer(0, `pow(sin(${x}),2)`)}+${layer(length / 2, `pow(cos(${x}),2)`)})`;
}

const tracks = {
  // Calm: Cmaj7, Am7, Fmaj7, G6, four seconds each, with a slow swell.
  calm: {
    expr: `(${pad(
      [
        [130.81, 164.81, 196.0, 246.94],
        [110.0, 130.81, 164.81, 196.0],
        [87.31, 110.0, 130.81, 164.81],
        [98.0, 123.47, 146.83, 196.0],
      ],
      4,
      0.06,
    )})*(0.85+0.15*sin(2*PI*0.1*t))`,
    filters: "lowpass=f=2200,aecho=0.8:0.6:180|370:0.35|0.22",
  },
  // Pulse: 104 beats a minute. Kick on the beat, plucked bass in eighths, a quiet pad: Am, F, C, G.
  pulse: (() => {
    const beat = 60 / 104;
    const chord = (8 * beat).toFixed(4);
    const tb = `mod(t,${beat.toFixed(4)})`;
    const te = `mod(t,${(beat / 2).toFixed(4)})`;
    const root = pick(`mod(floor(t/${chord}),4)`, [55.0, 43.65, 65.41, 49.0]);
    const kick = `0.55*sin(2*PI*(45+90*exp(-${tb}*35))*${tb})*exp(-${tb}*9)`;
    const bass = `0.28*min(1,${te}*200)*exp(-${te}*14)*(sin(2*PI*${root}*t)+0.3*sin(4*PI*${root}*t))`;
    const chords = pad(
      [
        [220.0, 261.63, 329.63],
        [174.61, 220.0, 261.63],
        [196.0, 261.63, 329.63],
        [196.0, 246.94, 293.66],
      ],
      Number(chord),
      0.035,
    );
    return { expr: `${kick}+${bass}+${chords}`, filters: "lowpass=f=5000,aecho=0.8:0.5:120:0.18" };
  })(),
  // Bright: a plucked arpeggio in eighths at 120 beats a minute over C, G, Am, F, with a light kick.
  bright: (() => {
    const step = 0.25;
    const te = `mod(t,${step})`;
    const k = `mod(floor(t/2),4)`;
    const n = `mod(floor(t/${step}),8)`;
    const ti = pick(n, [0, 1, 2, 3, 2, 1, 2, 1]);
    const base = pick(k, [261.63, 196.0, 220.0, 174.61]);
    // st/ld keep the note's frequency in a variable so it is worked out once per sample.
    const ratio = `if(eq(ld(1),0),1,if(eq(ld(1),1),if(eq(${k},2),1.1892,1.2599),if(eq(ld(1),2),1.4983,2)))`;
    const pluck = `0.32*min(1,${te}*300)*exp(-${te}*16)*(sin(2*PI*ld(0)*t)+0.35*exp(-${te}*10)*sin(4*PI*ld(0)*t))`;
    const kick = `0.25*sin(2*PI*(50+70*exp(-mod(t,0.5)*40))*mod(t,0.5))*exp(-mod(t,0.5)*12)`;
    const chords = pad(
      [
        [130.81, 164.81, 196.0],
        [98.0, 123.47, 146.83],
        [110.0, 130.81, 164.81],
        [87.31, 110.0, 130.81],
      ],
      2,
      0.03,
    );
    return { expr: `st(1,${ti});st(0,${base}*${ratio});${pluck}+${kick}+${chords}`, filters: "lowpass=f=6000,aecho=0.8:0.55:250:0.25" };
  })(),
};

for (const [name, { expr, filters }] of Object.entries(tracks)) {
  const file = path.join(OUT, `${name}.m4a`);
  const graph = `aevalsrc='${expr}':s=44100:d=${SECONDS},${filters},afade=t=in:d=0.8,loudnorm=I=-20:TP=-2:LRA=7,aresample=44100`;
  const r = spawnSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-filter_complex", graph, "-ac", "2", "-c:a", "aac", "-b:a", "128k", file], { encoding: "utf8" });
  if (r.status !== 0) {
    console.error(`${name}: ffmpeg failed\n${r.stderr || r.error?.message}`);
    process.exit(1);
  }
  console.log(`${file} (${(fs.statSync(file).size / 1024).toFixed(0)} KB)`);
}
