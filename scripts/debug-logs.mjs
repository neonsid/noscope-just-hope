#!/usr/bin/env node
// Read HomeScore's debug_events from Supabase, newest last.
//
//   npm run debug:logs                       last 50 events
//   npm run debug:logs -- --level warn       warnings and errors only
//   npm run debug:logs -- --since 2h         last two hours (m, h or d)
//   npm run debug:logs -- --session <id>     one browser session (shown on #/debug)
//   npm run debug:logs -- --event save_failed --limit 200
//   npm run debug:logs -- --json             one JSON object per line
//
// Needs VITE_SUPABASE_URL (or SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY in .env.local.
import { createClient } from '@supabase/supabase-js'
import { parseArgs } from 'node:util'

const { values: args } = parseArgs({
  options: {
    limit: { type: 'string', default: '50' },
    level: { type: 'string' },
    since: { type: 'string' },
    session: { type: 'string' },
    event: { type: 'string' },
    json: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
})

if (args.help) {
  const src = await import('node:fs').then((fs) => fs.readFileSync(new URL(import.meta.url), 'utf8'))
  console.log(
    src
      .split('\n')
      .filter((l) => l.startsWith('//'))
      .map((l) => l.slice(3))
      .join('\n'),
  )
  process.exit(0)
}

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) {
  console.error(
    'Missing Supabase settings. Add VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to .env.local (see .env.example).\n' +
      'Without Supabase, open the app at #/debug and use "Copy for AI" instead.',
  )
  process.exit(2)
}

const LEVELS = ['info', 'warn', 'error']
const limit = Number.parseInt(args.limit, 10)
if (!Number.isFinite(limit) || limit < 1) fail(`--limit must be a positive number, got "${args.limit}"`)

let query = createClient(url, key, { auth: { persistSession: false } })
  .from('debug_events')
  .select('occurred_at, session_id, level, event, message, data, route, app_version, user_agent')
  .order('occurred_at', { ascending: false })
  .limit(limit)

if (args.level) {
  if (!LEVELS.includes(args.level)) fail(`--level must be one of ${LEVELS.join(', ')}`)
  query = query.in('level', LEVELS.slice(LEVELS.indexOf(args.level)))
}
if (args.since) {
  const m = /^(\d+)([mhd])$/.exec(args.since)
  if (!m) fail('--since looks like 30m, 2h or 1d')
  const ms = Number(m[1]) * { m: 60e3, h: 3600e3, d: 86400e3 }[m[2]]
  query = query.gte('occurred_at', new Date(Date.now() - ms).toISOString())
}
if (args.session) query = query.eq('session_id', args.session)
if (args.event) query = query.eq('event', args.event)

const { data, error } = await query
if (error) {
  fail(
    `Supabase error: ${error.message}` +
      (/debug_events/.test(error.message) ? '\nHas supabase/schema.sql been run in this project?' : ''),
  )
}

const rows = data.reverse()
if (args.json) {
  for (const r of rows) console.log(JSON.stringify(r))
} else if (rows.length === 0) {
  console.log('No debug events match.')
} else {
  for (const r of rows) {
    const time = r.occurred_at.replace('T', ' ').slice(0, 19)
    const msg = r.message ? ` ${r.message}` : ''
    console.log(`${time}  ${r.level.toUpperCase().padEnd(5)}  ${r.event}${msg}`)
    console.log(`    session=${r.session_id.slice(0, 8)} route=${r.route} version=${r.app_version}`)
    if (r.data) console.log(`    ${JSON.stringify(r.data)}`)
  }
  const sessions = new Set(rows.map((r) => r.session_id)).size
  console.log(`\n${rows.length} event(s) from ${sessions} session(s).`)
}

function fail(msg) {
  console.error(msg)
  process.exit(1)
}
