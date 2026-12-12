# Orbio

The AI content engine for your startup, built on [Olostep](https://www.olostep.com).

Orbio finds people describing the problem your product solves, checks every quote word for word, and turns their words into user stories, X and LinkedIn posts, images, carousels and short videos. Every quote links to where it was said.

Built for the Agents at Work hackathon.

![A quote image Orbio made from a verified Reddit quote](public/showcase/quote-16x9.png)

## What a run does

You give Orbio your product website, an optional docs or feature page, the feature to promote, who buys it, and a depth. Then it runs seven steps:

1. **Read the product.** Olostep Maps ranks the pages on your site against the feature, and Olostep Scrape reads the best ones. The model pulls product facts, and code keeps a fact only if its quote appears word for word on the page.
2. **Plan the searches.** The model plans searches from four angles: the pain, the workarounds people use, complaints about alternatives and how-to questions. Code drops any search that names the product, and near duplicates.
3. **Find real conversations.** Olostep Search finds threads on Reddit, Hacker News, Stack Overflow, Indie Hackers and Product Hunt. Olostep Scrape reads live X search results. On Standard and Deep, Olostep Scrape reads the best threads in full. Deep adds a second round of searches written from the exact phrases people used.
4. **Judge the evidence.** The model groups complaints into problems. Code keeps a quote only if it appears word for word in its source. A problem needs at least 2 different people.
5. **Write user stories** for up to 3 problems: who, the situation, what they tried, what broke and how the product helps, using only checked product facts.
6. **Check claims with Olostep Answers.** Each story's key claim is checked on the live web and comes back supported, unclear or contradicted, with sources. A contradicted story gets no posts.
7. **Write the posts.** One X post (it fits 280 characters with the link) and one LinkedIn post per story, each with a link tagged by story.

From the run page you can then make a quote image, a proof image, a carousel and a short video from the same checked quotes, and try the Postiz demo for X and LinkedIn.

To try it fast, open **New research** and click **Use the Olostep example**.

## How Orbio uses Olostep

Olostep does all of the web work. The client is `src/lib/olostep.ts`, and the steps are in `src/lib/pipeline.ts`.

| Olostep endpoint | What Orbio uses it for |
| --- | --- |
| `POST /v1/maps` | Ranks the product site's pages against the feature (`search_query`, `top_n`), so Orbio reads the most relevant pages and skips blogs, translations and legal pages. |
| `POST /v1/scrapes` | Reads the product pages, live X search results (`x.com/search?f=live`) and, on Standard and Deep, full Hacker News, Stack Overflow, Indie Hackers and Product Hunt threads. |
| `POST /v1/searches` | Finds threads on each platform, using `include_domains`. |
| `POST /v1/answers` | Checks each story's key claim on the live web and returns a JSON verdict with sources. |

Each run records its completed Olostep calls by endpoint and the credits it used. The run page shows them in a **What Olostep did** panel.

One real Standard run, pointed at Olostep's own Answers API: 25 Olostep calls (1 Maps, 15 Scrapes, 6 Searches, 3 Answers), 174 credits, 43 conversations found, 14 of 15 quotes verified word for word, 3 stories with posts, 7 minutes 40 seconds.

### Depth

Set per run. The presets are `DEPTHS` in `src/lib/types.ts`.

| Depth | Searches | Threads read in full | Time | Olostep credits |
| --- | --- | --- | --- | --- |
| Quick | 6 | none | 3 to 5 min | 80 to 130 |
| Standard | 10 | up to 8 | 6 to 9 min | 150 to 250 |
| Deep | 14, then 6 follow-up searches | up to 16 | 9 to 15 min | 300 to 450 |

## What keeps it honest

- Code, not the model, checks every quote against the text Olostep returned, word for word.
- Product facts must quote the product's own pages, and posts may only claim those facts. A post that invents a fact is held back.
- A problem needs 2 or more different people before a story is written. If not enough people raised it, Orbio says so and writes nothing.
- Olostep Answers checks each story's key claim before posts are written.

## Media

- **Images:** a quote image and a proof image in 16:9, 1:1 and 4:5, rendered with `next/og` in `src/lib/visuals.tsx`.
- **Carousel:** 5 or 6 slides (the problem, real quotes, the fix, a closing slide), with a PDF for LinkedIn built with pdf-lib.
- **Video:** the slides joined into a 4:5 video under 30 seconds, rendered on your machine with ffmpeg in `src/lib/video.ts`.

No stock photos and no AI generated pictures.

## Run it locally

You need Node.js 20.19 or later, an Olostep API key, and a DeepSeek or Anthropic API key. ffmpeg is needed for videos (`brew install ffmpeg`).

```bash
npm install
cp .env.example .env.local   # then add your keys
npm run dev
```

Open http://localhost:3000.

| Variable | Required | What it does |
| --- | --- | --- |
| `OLOSTEP_API_KEY` | yes | All web research and claim checks. |
| `DEEPSEEK_API_KEY` or `ANTHROPIC_API_KEY` | one of them | The writing model. Claude (`claude-opus-5-5`) is used when `ANTHROPIC_API_KEY` is set. |
| `DEEPSEEK_MODEL` | no | Defaults to `deepseek-v4-pro`. |

## Postiz demo

Choose a research run on Overview and select X or LinkedIn. Use **Send** to save a draft, schedule a time or simulate publishing now. **Planner** shows a monthly or weekly calendar in your browser’s time zone. Click a date or drag an unscheduled post onto the calendar to pick a time. Filter by research run or open a calendar entry to review it. You can change the schedule, move an entry back to drafts or remove it to reset the demo. Scheduled entries appear as published once their time passes, even after restarting the app.

Each run stores a snapshot of the text, link and media selection per story and network. No Postiz key, OAuth or MCP connection is needed. Nothing is uploaded to Postiz or published to a social account.

## Data

Orbio stores runs in Supabase Postgres when `DATABASE_URL` is set. For local development without a database, it stores them as JSON in `data/runs/`. Rendered videos are saved in `data/media/`.

### Move local runs to Supabase

1. Let active runs finish and stop the app.
2. In your Supabase project's **Connect** dialog, copy the **Session pooler** connection string into `DATABASE_URL` in `.env.local`. Replace the password placeholder and append `?sslmode=verify-full` if the string has no TLS setting. Keep this variable on the server.
3. Run `npm run db:migrate` to create `orbio.runs` and import the run files. Existing database records take precedence when IDs match. The original files are kept as a backup.
4. Start the app with `npm run dev`. The research dashboard and run APIs will use Supabase.

## Project layout

| Path | What it is |
| --- | --- |
| `src/lib/olostep.ts` | Olostep client: maps, scrapes, searches, answers |
| `src/lib/pipeline.ts` | The seven run steps |
| `src/lib/xposts.ts` | Turns Olostep's X search markdown into posts |
| `src/lib/visuals.tsx`, `src/lib/video.ts` | Images, carousel slides and video |
| `src/lib/postiz.ts` | Local Postiz demo channels and scheduling |
| `src/lib/store.ts` | Run storage in Supabase Postgres or local JSON |
| `src/app/api/` | Routes for runs, media and Postiz |
| `src/app/(site)/` | Home page |
| `src/app/(app)/` | Overview, research runs, planner, settings |

## Stack

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 and shadcn/ui. Writing with DeepSeek or Claude. Images with `next/og`, PDFs with pdf-lib, video with ffmpeg. Simulated publishing in the Postiz demo. Platform logos from Simple Icons (CC0).

## Known limits

- Reddit threads are not read in full. On our Olostep account, Reddit scrapes need approval, so Reddit quotes come from search results.
- Publishing is simulated. Deleting a research run also removes its planner entries.
- Rendered videos are stored on the machine that creates them.
