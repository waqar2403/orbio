# Orbio design

How Orbio looks, sounds and moves. The values here come from the code: tokens in `src/app/globals.css`, fonts in `src/app/layout.tsx`, media in `src/lib/visuals.tsx`. If the two disagree, the code wins and this file should be fixed.

## Positioning

- **Line:** The AI content engine for your startup.
- **Angle:** Olostep is the engine. Every page, thread and claim check comes from the live web through Olostep Maps, Scrape, Search and Answers.
- **Promise:** Real quotes, checked word for word, turned into posts, images, carousels and videos.

## Principles

1. **Blue leads.** `#2563eb` is the one accent: primary actions, links, live states and key numbers. Everything else is neutral.
2. **Dots are the motif.** Progress, numbers, meters and backgrounds are drawn with dot grids, never with generic spinners or gradients.
3. **Olostep has its own surface.** A dark ink panel with a faint blue dot grid appears only where Olostep is at work, so users learn what it means.
4. **Show real things.** Screens, quotes and numbers come from real runs. No invented customers, quotes or metrics.
5. **The important 80 percent first.** Each view leads with what people act on (posts, the next run). Details sit behind tabs, menus or `<details>`.
6. **One primary action per view.** It is the blue pill. Everything else is outline, ghost or a menu item.

## Color

| Token | Value | Use |
| --- | --- | --- |
| `--background` | `#ffffff` | Page |
| `--foreground` | `#030712` | Text, ink |
| `--muted` | `#f3f4f6` | Quiet fills, tabs track |
| `--muted-foreground` | `#6b7280` | Secondary text |
| `--border` | `#e5e7eb` | Card and control borders |
| `--brand` / `--primary` | `#2563eb` | Primary buttons, links, live dots, key numbers |
| `--brand-ink` | `#1d4ed8` | Brand text on light brand fills |
| `--brand-soft` | `#eff5ff` | Light brand fills: badges, icon tiles |
| `--engine` | `#050a1a` | Olostep surface background |
| `--engine-dot` | `#60a5fa` | Dots and numbers on the Olostep surface |
| `--warn` | `#c2410c` | Held back posts, cautions |
| `--destructive` | `#dc2626` | Errors, dropped quotes |
| `--sidebar` | `#f9fafb` | App sidebar |
| `--sidebar-accent` | `#eaf1ff` | Active nav item |

Rules: one accent per view. Never use color alone to carry meaning; pair it with an icon or a word (for example a check mark and "Found word for word").

## Surfaces

| Surface | Look | Where |
| --- | --- | --- |
| White | `bg-background` | Default for pages and cards |
| Muted band | `bg-muted/40` with top and bottom borders | Alternating home sections (Checks) |
| Blue frame | `bg-brand` with a white dot grid, masked to the edges | Home product tour frame, final call to action |
| Engine | `surface-engine` utility, or `bg-engine` with a dot grid | Only for Olostep: home engine band, hero pill, run page "What Olostep did" panel, sidebar credits card |

`surface-engine` sets the ink background, a 14px grid of `--engine-dot` at 26 percent, and white text.

## Typography

| Role | Font | Notes |
| --- | --- | --- |
| UI and headings | Rethink Sans (`--font-rethink`) | Sentence case everywhere |
| Numbers | Doto 900 (`font-data`) | Dot matrix digits for counts, credits and meters. Doto draws `:` as crosses, so times use two plain dots (see `StatValue` in `home/engine.tsx`) |
| Code, queries, URLs | Geist Mono (`font-mono`) | Search queries, counters like `232/280` |

Scale used on the home page:

- **Hero:** 48px, 72px from `sm`, 84px from `lg`; leading 0.98; tracking -0.045em; `text-balance`. Second line in `muted-foreground` at 55 percent.
- **Section headline:** two tone, 36px, 48px, 60px; tracking -0.035em. Line two in `muted-foreground` at 60 percent.
- **Eyebrow:** 14px medium in brand blue (blue 300 on the engine surface).
- **Body:** 18px on marketing, `text-pretty`, max width about 42rem. The app uses 14px.

## Shape and spacing

- Base radius `0.5rem`. Cards use `rounded-xl` to `rounded-3xl`; large frames use 28px to 32px.
- Buttons and toggles are pills (`rounded-full`).
- Borders give structure, shadows give depth. The primary button has a soft blue glow: `0 8px 24px -8px rgba(37,99,235,0.6)`.
- Content width `max-w-6xl`, side padding `px-5` and `sm:px-8`. Home sections use `py-24` and `sm:py-32`.
- Spacing follows the 4px Tailwind scale. Group with space before adding dividers.

## Controls

- **Primary:** blue pill, 44px tall on marketing (`h-11`), white text, blue glow.
- **Secondary:** outline pill on white.
- **Press:** `active:scale-[0.97]`.
- **Focus:** `focus-visible:ring-[3px] ring-ring/50`. Every interactive element has a visible focus ring.
- **Destructive actions** (delete run) always confirm in a dialog.

## Dot motif

| Element | Where |
| --- | --- |
| Dot orbit | Behind the home hero (`components/dot-orbit.tsx`, pure SVG) |
| Dot grid frames | Blue tour frame, final call to action, engine band |
| Progress grid | Live run display: one 5 by 3 dot block per step, pulsing while running |
| Dot meter | Sidebar credits card: one dot per 50 credits, 20 dots |
| Pulse rows | Engine step cards, dots lighting in sequence |
| Engine glyph | 3 by 3 dots, Orbio's marker for "Olostep at work" (`components/engine-glyph.tsx`). Not Olostep's logo |
| Dot numbers | Proof image people count, drawn as a 5 by 7 dot glyph |

## Logos

- Platform and service logos come from Simple Icons (CC0), copied into `src/lib/brand-icons.ts` and drawn by `components/platform-icon.tsx`.
- X and Indie Hackers use `currentColor`; the others use their brand color.
- Olostep has no Simple Icon, so the app uses the engine glyph or a letter tile, never a made-up logo.
- Orbio's own mark (`OrbioMark`) is a dotted orbit on a blue rounded square.

## Motion

- **Easing:** `cubic-bezier(0.23, 1, 0.32, 1)` for UI. No ease-in.
- **Durations:** fade-up 260ms for tab content; dot pulse 1.4s loop for live states; marquee 40s.
- **Only `transform` and `opacity` animate.**
- **Reduced motion:** a global rule cuts animations to one short run, and the home sample video pauses and shows controls.
- Nothing that people do many times a day animates beyond a press.

## Media

Made from the same checked quotes, rendered with `next/og` (Satori) using Rethink Sans.

| Format | Size |
| --- | --- |
| Landscape 16:9 | 1200 by 675 |
| Square 1:1 | 1080 by 1080 |
| Portrait 4:5 | 1080 by 1350 |

- **Quote image:** the card quote, its source platform, and the footer.
- **Proof image:** the people count as a dot number, the problem, and the platforms.
- **Carousel:** cover, up to 3 quote slides, how the product fixes it, and a blue closing slide.
- **Video:** the carousel slides at 4:5 with a slow zoom and 0.5s cross fades, under 30 seconds, rendered with ffmpeg.
- **Signatures:** "Checked with Orbio" on the proof image; the closing slide says "Real quotes from public posts, checked word for word against the source."
- No stock photos, no AI generated pictures.

Satori notes: every element with more than one child needs `display: flex`, and fragments lose `gap`, so use explicit containers and margins.

## Voice and copy

- No em dashes and no en dashes. Use commas, colons or a full stop.
- Plain words, short sentences, sentence case. No hype words such as revolutionary, seamless or game changer.
- Specific beats clever: name the Olostep endpoint, the platform, the number.
- Every claim must match what the code does. Numbers come from real runs (the sample run is a Standard run on Olostep's Answers API: 25 Olostep calls, 174 credits, 43 conversations, 14 of 15 quotes verified, 3 stories with posts, 7 minutes 40 seconds).
- Say no plainly: if not enough people raised a problem, Orbio says so and writes nothing.

## Accessibility

- The main home page buttons are 44px tall (`h-11`). Compact controls in the header and the app are 32px to 36px.
- Visible focus rings on every control.
- Give icon only buttons a label. Decorative dots and glyphs are `aria-hidden`.
- Small text uses `muted-foreground` at full strength. Lighter tints are only for large display text, like the second line of a headline.
- Respect `prefers-reduced-motion`.

## Where things live

| Path | What |
| --- | --- |
| `src/app/globals.css` | Tokens, `surface-engine`, motion utilities |
| `src/components/brand.tsx` | Orbio mark and logo |
| `src/components/engine-glyph.tsx` | Olostep engine glyph |
| `src/components/platform-icon.tsx` | Platform and service logos |
| `src/components/home/` | Home tour, engine band, formats, widgets |
| `src/components/run/` | Run page, story and post editor, media panel, Olostep panel |
| `src/lib/visuals.tsx` | Image, proof and carousel designs |
