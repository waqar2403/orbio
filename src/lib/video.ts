import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SOUNDS, type Deck, type Run, type Sound, type Theme } from "./types";
import { isDeck, isTheme, renderSlide, slideCount, slideSeconds, storyData } from "./visuals";

// A short 4:5 video made from the carousel slides: slow zoom on each, crossfades between,
// with an optional soundtrack from public/sounds. Rendered locally with ffmpeg; nothing leaves the machine.

const DIR = path.join(process.cwd(), "data", "media");
const SOUND_DIR = path.join(process.cwd(), "public", "sounds");
const FADE = 0.5;
type Job = { status: "rendering" | "failed"; error?: string; startedAt: number };
const jobs = new Map<string, Job>();

export type VideoOptions = { theme: Theme; deck: Deck; sound: Sound };
export const DEFAULT_VIDEO: VideoOptions = { theme: "clean", deck: "story", sound: "none" };

export function videoOptions(q: URLSearchParams | { theme?: unknown; deck?: unknown; sound?: unknown }): VideoOptions {
  const get = (k: string) => (q instanceof URLSearchParams ? q.get(k) : (q as Record<string, unknown>)[k]);
  const theme = get("theme");
  const deck = get("deck");
  const sound = get("sound");
  return {
    theme: isTheme(theme) ? theme : DEFAULT_VIDEO.theme,
    deck: isDeck(deck) ? deck : DEFAULT_VIDEO.deck,
    sound: typeof sound === "string" && sound in SOUNDS ? (sound as Sound) : DEFAULT_VIDEO.sound,
  };
}

// The original default video keeps its old file name, so videos made before templates still show up.
const key = (id: string, story: string, o: VideoOptions = DEFAULT_VIDEO) => {
  const base = `${id}-${story.toLowerCase()}`;
  return o.theme === "clean" && o.deck === "story" && o.sound === "none" ? base : `${base}-${o.theme}-${o.deck}-${o.sound}`;
};
export const videoPath = (id: string, story: string, o?: VideoOptions) => path.join(DIR, `${key(id, story, o)}.mp4`);

// Hosts like Vercel and Render have no ffmpeg and no lasting disk, so the slideshow only renders locally.
// Set VIDEO_RENDER=on to force it where ffmpeg and a writable disk exist, or off where ffmpeg is missing.
export const canRenderVideo = () => process.env.VIDEO_RENDER === "on" || (process.env.VIDEO_RENDER !== "off" && !(process.env.VERCEL || process.env.RENDER));

export function videoStatus(id: string, story: string, o: VideoOptions = DEFAULT_VIDEO) {
  const file = videoPath(id, story, o);
  const job = jobs.get(key(id, story, o));
  if (job?.status === "rendering") return { status: "rendering" as const, startedAt: job.startedAt };
  if (fs.existsSync(file)) {
    const st = fs.statSync(file);
    return { status: "ready" as const, bytes: st.size, updatedAt: st.mtimeMs };
  }
  if (job?.status === "failed") return { status: "failed" as const, error: job.error };
  return { status: "none" as const };
}

function run(cmd: string, args: string[], timeoutMs: number) {
  return new Promise<void>((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (c) => (err = (err + c).slice(-2000)));
    const timer = setTimeout(() => p.kill("SIGKILL"), timeoutMs);
    p.on("error", (e) => {
      clearTimeout(timer);
      reject(new Error(e.message.includes("ENOENT") ? "ffmpeg isn't installed. Install it with: brew install ffmpeg" : e.message));
    });
    p.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg failed: ${err.split("\n").filter(Boolean).slice(-2).join(" ")}`));
    });
  });
}

export function startVideo(runData: Run, story: string, o: VideoOptions = DEFAULT_VIDEO) {
  const k = key(runData.id, story, o);
  if (jobs.get(k)?.status === "rendering") return;
  jobs.set(k, { status: "rendering", startedAt: Date.now() });
  // One render at a time: each takes several hundred MB, so on a small server they wait in line.
  queue = queue
    .then(() => render(runData, story, o))
    .then(() => void jobs.delete(k))
    .catch((e) => void jobs.set(k, { status: "failed", error: (e as Error).message, startedAt: Date.now() }));
}
let queue: Promise<void> = Promise.resolve();

async function render(r: Run, story: string, o: VideoOptions) {
  const d = storyData(r, story);
  if (!d) throw new Error("No post for this story");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "orbio-video-"));
  try {
    const n = slideCount(d, o.deck);
    // Give people time to read: longer text stays longer.
    const durations = slideSeconds(d, o.deck);
    for (let i = 0; i < n; i++) {
      const png = Buffer.from(await (await renderSlide(d, i, "portrait", o.theme, o.deck)).arrayBuffer());
      fs.writeFileSync(path.join(tmp, `s${i}.png`), png);
    }
    const args: string[] = ["-y"];
    durations.forEach((t, i) => args.push("-loop", "1", "-framerate", "30", "-t", t.toFixed(2), "-i", path.join(tmp, `s${i}.png`)));
    const parts: string[] = [];
    durations.forEach((t, i) => {
      const frames = Math.round(t * 30);
      parts.push(
        `[${i}:v]scale=2160:-1,zoompan=z='1+0.03*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1350:fps=30,trim=duration=${t.toFixed(2)},setpts=PTS-STARTPTS,fps=30,format=yuv420p[v${i}]`,
      );
    });
    let last = "v0";
    let offset = 0;
    for (let i = 1; i < n; i++) {
      offset += durations[i - 1] - FADE;
      const out = i === n - 1 ? "out" : `x${i}`;
      parts.push(`[${last}][v${i}]xfade=transition=fade:duration=${FADE}:offset=${offset.toFixed(2)}[${out}]`);
      last = out;
    }
    // The soundtrack fades in, and fades out with the last slide.
    const total = durations.reduce((a, b) => a + b, 0) - FADE * (n - 1);
    const audio: string[] = [];
    if (o.sound !== "none") {
      const track = path.join(SOUND_DIR, `${o.sound}.m4a`);
      if (!fs.existsSync(track)) throw new Error(`The ${SOUNDS[o.sound].label} soundtrack is missing. Run: node scripts/make-sounds.mjs`);
      args.push("-stream_loop", "-1", "-i", track);
      parts.push(`[${n}:a]atrim=0:${total.toFixed(2)},asetpts=PTS-STARTPTS,afade=t=in:d=0.6,afade=t=out:st=${Math.max(0, total - 1.6).toFixed(2)}:d=1.6[aout]`);
      audio.push("-map", "[aout]", "-c:a", "aac", "-b:a", "128k");
    }
    fs.mkdirSync(DIR, { recursive: true });
    const tmpOut = path.join(tmp, "out.mp4");
    args.push("-filter_complex", parts.join(";"), "-map", `[${n > 1 ? "out" : "v0"}]`, ...audio, "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-t", total.toFixed(2), tmpOut);
    // FFMPEG_PATH points at a bundled binary on servers without a system ffmpeg.
    await run(process.env.FFMPEG_PATH || "ffmpeg", args, 240_000);
    fs.copyFileSync(tmpOut, videoPath(r.id, story, o));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
