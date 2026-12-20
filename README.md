# Orbio

The AI content engine for your startup, built on [Olostep](https://www.olostep.com). Built for the Agents at Work hackathon.

Orbio finds people describing the problem your product solves, checks every quote word for word, and turns what they said into X and LinkedIn posts, images and carousels in the tone you pick.

![A quote image Orbio made from a verified Reddit quote](public/showcase/quote-16x9.png)

## Try it

Open the app and click **Try the demo account** on the login page. It holds three sample runs (Linear, Resend and Granola), each a Standard run with different tones. They ran in parallel and each finished in about 10 minutes.

## How Orbio uses Olostep

Olostep does all of the web work. The client is `src/lib/olostep.ts`; the run steps are in `src/lib/pipeline.ts`.

| Endpoint | Use |
| --- | --- |
| `POST /v1/maps` | Ranks the product site's pages against the feature, so Orbio reads the relevant ones. |
| `POST /v1/scrapes` | Reads product pages, live X search, GitHub issue search, your own links, and full threads on Hacker News, Stack Overflow, Indie Hackers and Product Hunt. |
| `POST /v1/searches` | Finds threads, Q&A and reviews per source with `include_domains`. |
| `POST /v1/answers` | Checks each buyer problem's key claim on the live web, with sources. |

The Linear sample: 28 Olostep calls (1 Maps, 17 Scrapes, 7 Searches, 3 Answers), 191 credits, 65 conversations, 12 of 12 quotes verified, 4 buyer problems, 4 posts.

| Depth | Searches | Threads read in full | Time | Credits |
| --- | --- | --- | --- | --- |
| Quick | 6 | none | 3 to 5 min | 80 to 130 |
| Standard | 10 | up to 8 | 6 to 9 min | 150 to 250 |
| Deep | 14, plus 6 follow-ups | up to 16 | 9 to 15 min | 300 to 450 |

Quick is the default. The form shows only each depth's time.

Writing more posts from a finished run uses no Olostep credits.

## What you get

- **Posts:** up to 10 for X and up to 10 for LinkedIn per run, set separately. Each comes from one buyer problem and one angle. Tone per network: Professional, Casual, Twitter style, Fun or your own words.
- **Evidence:** every quote links to its source, with its traction (likes, replies, comments or votes) where Olostep saw it.
- **Media:** images in 4 layouts and 4 styles, carousels with a LinkedIn PDF, and a quick video slideshow. They carry the product's real logo.
- **Scheduling:** a planner with a Postiz demo, or your own Postiz account (Settings). An auto-schedule agent fills your next free slots, for one research or all of them, and can schedule new posts when a run finishes.

## What keeps it honest

- Code checks every quote against the text Olostep returned. A problem needs at least 2 different people.
- Posts may only claim facts quoted from the product's own pages.
- An internal quality check rewrites weak posts and drops off-topic or unsupported ones. If nothing passes, the run says so.

## Run it locally

Needs Node.js 20.19+, an Olostep key and a Qwen (ModelScope), DeepSeek or Anthropic key. ffmpeg is needed for the slideshow.

```bash
npm install
cp .env.example .env.local   # add your keys
npm run dev
```

| Variable | What it does |
| --- | --- |
| `OLOSTEP_API_KEY` | Web research and claim checks. Required. |
| `QWEN_API_KEY`, `DEEPSEEK_API_KEY` or `ANTHROPIC_API_KEY` | The writing model. Claude is used when its key is set, otherwise Qwen through ModelScope, with DeepSeek taking over any step Qwen fails. `QWEN_MODEL` and `QWEN_BASE_URL` change the model and address. |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_PUBLISHABLE_KEY` | Run storage and email login. Run `supabase/runs-data-api.sql` once. Without them, runs are JSON files in `data/` and there is no login. |
| `TRIAL_RUNS_PER_DEVICE` | Free research runs per device while Orbio provides the keys (default 2). |
| `DAILY_RUN_LIMIT` | Research runs the whole site can start per day (default 30). |
| `RUN_TIME_LIMIT` | Seconds a run may take. On Vercel it is 300: research gets the first third, and Standard and Deep runs make only the extra searches and full reads that fit in it (raise `maxDuration` in `src/app/api/runs/route.ts` with it; Vercel Pro allows 800). On Render it is 900. Other hosts have no limit. |
| `UNLIMITED_EMAILS` | Comma-separated account emails with no limits, such as yours. |

## Accounts

With Supabase set, people sign up with email and password. Each account sees and can delete only its own research. For a limited time Orbio provides Qwen and Olostep, so new accounts need no keys. Each device gets 2 free research runs, counted by a cookie, and the whole site has a daily cap. Deleting a run doesn't give the run back. The demo account works like any account. Deleting a run that is still in progress stops it.

## Deploy

- **Vercel:** import the repo and add the variables. Use Pro, since runs take up to 15 minutes and Hobby stops functions at 300 seconds. The slideshow is off there (no ffmpeg).
- **Any Linux server:** `NEXT_OUTPUT=standalone npm run build`, copy `.next/standalone` with `.next/static` inside it, then run `node server.js` with `PORT` set. Without a certificate, set `COOKIE_SECURE=false`. For the slideshow, point `FFMPEG_PATH` at an ffmpeg binary (the `ffmpeg-static` package works), or set `VIDEO_RENDER=off`.
- **Render:** `render.yaml` sets it up: in the Render dashboard pick New, Blueprint, this repository, and paste the keys. Runs stop at 15 minutes. The free plan sleeps after 15 idle minutes; run `supabase/keep-awake.sql` once (with your Render address) so Supabase calls `/api/health` every 5 minutes and it stays awake.

## Known limits

- Reddit, Quora and review site quotes come from search results, not full threads.
- Custom video agents are a placeholder; the slideshow is basic.
- Product logos come from Google's favicon service.

## Stack

Next.js 16, React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Qwen, DeepSeek or Claude, `next/og`, pdf-lib, ffmpeg, Supabase. Platform logos from Simple Icons (CC0).
