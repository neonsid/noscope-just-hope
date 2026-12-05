# HomeScore: notes for AI assistants

Vite + React + TypeScript + Tailwind v4 prototype. `npm run dev`, `npm run build` (runs `tsc -b`), `npm run lint`
(oxlint), `npm run format` (Prettier). See README.md for the product and architecture.

## Debugging a reported problem

The app logs errors and flow breadcrumbs through `logEvent()` in `src/lib/debug.ts`. Start there, not with guesses.

1. **Supabase configured** (`.env.local` has `VITE_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`):
   - `npm run debug:logs -- --level warn --since 1h` for recent problems
   - `npm run debug:logs -- --session <id>` to replay one user's session in order
   - `npm run debug:logs -- --json` for machine-readable output
2. **No Supabase:** ask the user to open the app at `#/debug`, tap **Copy for AI** and paste the report.

Every event has `app_version` (`<package version>+<git sha>`): check out that commit if the code has moved on.
`app_start` events record device capabilities (secure context, camera, MediaRecorder, IndexedDB), which explain
most camera and recording failures. Camera access needs https (or localhost).

Event names: `app_start`, `home_created`, `room_added`, `capture_saved`, `dims_saved`, `room_finished` (breadcrumbs);
`camera_unavailable`, `recording_unsupported`, `empty_recording`, `supabase_load_failed` (warn);
`save_failed`, `delete_failed`, `video_store_failed`, `recorder_error`, `render_crash`, `uncaught_error`,
`unhandled_rejection` (error).

When adding a feature with a failure path, log it with `logEvent('error' | 'warn', 'snake_case_name', data)` and
add the name above. Never log video contents, credentials or the service role key.

## Conventions

- All lengths are stored in metres; convert only for display (`src/lib/util.ts`).
- Room status and the risk report are derived, never stored as truth: `src/lib/status.ts`, `src/lib/assessment.ts`.
- Safety rules live in `src/lib/rules.ts`; each needs `why`, `fix` and a `reference`.
- Use `LinkButton` for navigation styled as a button; never nest a `<button>` inside a `<Link>`.
