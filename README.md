# HomeScore

A mobile-first web prototype. Walk through each room of a home, confirm its dimensions and answer a few safety
questions; HomeScore shows which rooms are covered, draws floor plans per floor, and gives an explainable risk
summary that keeps **identified risks** separate from **missing information**.

> **Accuracy note.** A browser video is not a 3D measurement. Users record a walkthrough as a visual record and
> confirm dimensions themselves; plans are generated from that structured data. The app makes no ±10 mm or
> automatic-3D claims.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173
```

The camera only works in a secure context: `localhost` on your computer, or an `https://` URL on a phone (deploy to
Vercel to test on a phone). Without a camera, the capture step offers **Upload a video** or **Skip to dimensions**.

Other scripts: `npm run build`, `npm run preview`, `npm run lint`, `npm run format`.

### Storage

- **Default:** everything is saved in the browser (localStorage); walkthrough videos go to IndexedDB on the device.
- **Supabase (optional):** run [`supabase/schema.sql`](supabase/schema.sql) in your project, copy `.env.example` to
  `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Homes, floors and rooms then sync to
  Supabase, with the local copy kept as a fallback for bad wifi. Videos stay on the device. The schema's open RLS
  policies are for the hackathon demo only.

The header on the homes screen shows which storage is in use.

### Debug logging

Errors and flow breadcrumbs (room added, capture saved, camera unavailable, save failed, crashes…) are logged by
`src/lib/debug.ts`:

- **On the device:** open `#/debug` (the "Debug log" link on the homes screen) to see events and tap **Copy for AI**
  to get a paste-ready report.
- **In Supabase:** when the `VITE_SUPABASE_*` variables are set, events are also sent to the `debug_events` table. The
  browser can only insert. To read them, add `SUPABASE_SERVICE_ROLE_KEY` to `.env.local` (never with a `VITE_`
  prefix) and run:

  ```bash
  npm run debug:logs                         # last 50 events
  npm run debug:logs -- --level warn --since 2h
  npm run debug:logs -- --session <id> --json
  ```

[`CLAUDE.md`](CLAUDE.md) tells AI assistants to start debugging from these logs.

### Deploy

Push to GitHub and import the repo in Vercel (framework preset: Vite). The app uses hash routing, so no rewrite rules
are needed. Add the two `VITE_SUPABASE_*` variables in Vercel if you use Supabase.

## How it works

```
Homes list → Create home → Home hub (floor tabs + Rooms | Plan | Report)
                              │
                              └─ Add room → Capture wizard:
                                   Tips → Record (tap Wall 1–4, Floor, Ceiling) → Review
                                   → Confirm dimensions → Safety check → Done
```

| Status | Meaning |
| --- | --- |
| **Complete** | Walkthrough covers all 6 checkpoints, dimensions confirmed, every safety question answered |
| **Partial** | Some of the above is missing (the room sheet lists what) |
| **Not scanned** | Nothing captured yet |

**Report.** Rules in [`src/lib/rules.ts`](src/lib/rules.ts) ask room-type-specific questions (e.g. GFCI outlets in
kitchens and bathrooms, handrails on stairs, escape windows in bedrooms) and check confirmed dimensions (low
ceilings, undersized or windowless bedrooms). A floor-level rule checks for a smoke alarm on every level. Each risk
says why it matters, what to do and which code or guidance it comes from. **"Not sure" answers become missing
information, not risks.** The score starts at 100 and deducts 15 / 8 / 3 per high / medium / low risk, and is always
shown with how many rooms it's based on and a confidence level.

References are US model codes (NFPA, NEC, IRC) and agency guidance (CPSC, CDC, USFA), for orientation only. This is
not a professional inspection.

**Floor plans.** Rooms are packed automatically into a schematic layout from their confirmed dimensions (we know each
room's size, not where it sits). 2D is SVG; 3D is Three.js and loads only when opened.

## Demo script

1. On the empty homes screen tap **Try a demo home** (two floors, five rooms in mixed states).
2. **Rooms:** show coverage, the partial Hallway, and **Finish: Hallway**.
3. **Plan:** switch floors, toggle 2D / 3D, tap a room.
4. **Report:** score with confidence, tap a risk to show its explanation and source, then **Scan now** on the
   Bathroom to record it live.
5. Refresh the page to show everything persisted.

## Project layout

```
src/
  lib/          rules, status, assessment, layout, storage (local / Supabase / video), demo data
  components/   UI primitives, status badges, 2D and 3D floor plans, room sheet
  pages/        homes list, create home, add room, hub tabs, capture wizard steps
supabase/       schema.sql (app tables + debug_events)
scripts/        debug-logs.mjs
```

## After the hackathon

Replace the assisted capture with native scanning (Apple RoomPlan/ARKit on LiDAR iPhones, ARCore on supported
Android devices), and validate measurement accuracy against known references before making any ±10 mm claim.
