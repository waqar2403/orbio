import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Run } from "./types";
import { renderSlide, slideCount, storyData } from "./visuals";

// A short 4:5 video made from the carousel slides: slow zoom on each, crossfades between.
// Rendered locally with ffmpeg; nothing leaves the machine.

const DIR = path.join(process.cwd(), "data", "media");
const FADE = 0.5;
type Job = { status: "rendering" | "failed"; error?: string; startedAt: number };
const jobs = new Map<string, Job>();

const key = (id: string, story: string) => `${id}-${story.toLowerCase()}`;
export const videoPath = (id: string, story: string) => path.join(DIR, `${key(id, story)}.mp4`);

export function videoStatus(id: string, story: string) {
  const file = videoPath(id, story);
  const job = jobs.get(key(id, story));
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

export function startVideo(runData: Run, story: string) {
  const k = key(runData.id, story);
  if (jobs.get(k)?.status === "rendering") return;
  jobs.set(k, { status: "rendering", startedAt: Date.now() });
  render(runData, story)
    .then(() => jobs.delete(k))
    .catch((e) => jobs.set(k, { status: "failed", error: (e as Error).message, startedAt: Date.now() }));
}

async function render(r: Run, story: string) {
  const d = storyData(r, story);
  if (!d) throw new Error("No post for this story");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "orbio-video-"));
  try {
    const n = slideCount(d);
    const quotes = d.quotes.slice(0, 3);
    // Give people time to read: longer quotes stay longer.
    const durations = Array.from({ length: n }, (_, i) =>
      i === 0 ? 3.5 : i <= quotes.length ? Math.min(6, 3 + quotes[i - 1].text.length / 45) : i === n - 1 ? 2.5 : 4.5,
    );
    for (let i = 0; i < n; i++) {
      const png = Buffer.from(await (await renderSlide(d, i)).arrayBuffer());
      fs.writeFileSync(path.join(tmp, `s${i}.png`), png);
    }
    const args: string[] = ["-y"];
    durations.forEach((t, i) => args.push("-loop", "1", "-framerate", "30", "-t", t.toFixed(2), "-i", path.join(tmp, `s${i}.png`)));
    const parts: string[] = [];
    durations.forEach((t, i) => {
      const frames = Math.round(t * 30);
      parts.push(
        `[${i}:v]scale=2160:-1,zoompan=z='1+0.03*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1350:fps=30,trim=duration=${t.toFixed(2)},setpts=PTS-STARTPTS,format=yuv420p[v${i}]`,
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
    fs.mkdirSync(DIR, { recursive: true });
    const tmpOut = path.join(tmp, "out.mp4");
    args.push("-filter_complex", parts.join(";"), "-map", `[${n > 1 ? "out" : "v0"}]`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p", "-movflags", "+faststart", tmpOut);
    await run("ffmpeg", args, 240_000);
    fs.copyFileSync(tmpOut, videoPath(r.id, story));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
