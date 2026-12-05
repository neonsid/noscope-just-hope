import { supabase } from './supabaseClient'
import { uid } from './util'

/**
 * Debug log for diagnosing problems (by a person or an AI assistant).
 *
 * Every event is kept in a ring buffer on the device (see #/debug) and, when
 * Supabase is configured, also sent in batches to the `debug_events` table so it
 * can be read with `npm run debug:logs`. Logging must never break the app, so
 * every failure in here is swallowed.
 */

export type Level = 'info' | 'warn' | 'error'

export interface DebugEvent {
  id: string
  occurred_at: string
  session_id: string
  level: Level
  event: string
  message: string | null
  data: unknown
  route: string
  app_version: string
  user_agent: string
}

const KEY = 'homescore:debug:v1'
const MAX_LOCAL = 300
const MAX_QUEUE = 500
const FLUSH_MS = 3000

export const APP_VERSION = __APP_VERSION__
export const remoteLogging = supabase !== null

function sessionId() {
  try {
    let id = sessionStorage.getItem('homescore:session')
    if (!id) {
      id = uid()
      sessionStorage.setItem('homescore:session', id)
    }
    return id
  } catch {
    return 'no-session-storage'
  }
}
export const SESSION_ID = sessionId()

/** Errors don't survive JSON.stringify; turn them (and anything odd) into plain data. */
function toPlain(value: unknown, depth = 0): unknown {
  if (value instanceof Error || value instanceof DOMException) {
    return { name: value.name, message: value.message, stack: value.stack?.split('\n').slice(0, 8).join('\n') }
  }
  if (value instanceof Blob) return { blob: value.type, bytes: value.size }
  if (depth > 4) return '[too deep]'
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => toPlain(v, depth + 1))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toPlain(v, depth + 1)]))
  }
  if (typeof value === 'string' && value.length > 2000) return value.slice(0, 2000) + '…'
  return value
}

export function readLocalEvents(): DebugEvent[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as DebugEvent[]
  } catch {
    return []
  }
}

export function clearLocalEvents() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}

let queue: DebugEvent[] = []
let timer: ReturnType<typeof setTimeout> | null = null
let flushing = false

async function flush() {
  timer = null
  if (!supabase || flushing || queue.length === 0) return
  flushing = true
  const batch = queue
  queue = []
  try {
    const { error } = await supabase.from('debug_events').insert(batch)
    if (error) throw error
  } catch {
    // Put the batch back for the next attempt; drop the oldest if it grows too big.
    queue = [...batch, ...queue].slice(-MAX_QUEUE)
  } finally {
    flushing = false
  }
}

function scheduleFlush() {
  if (supabase && !timer) timer = setTimeout(flush, FLUSH_MS)
}

export function logEvent(level: Level, event: string, data?: unknown, message?: string) {
  try {
    const e: DebugEvent = {
      id: uid(),
      occurred_at: new Date().toISOString(),
      session_id: SESSION_ID,
      level,
      event,
      message: message ?? null,
      data: data === undefined ? null : toPlain(data),
      route: location.hash.replace(/^#/, '') || '/',
      app_version: APP_VERSION,
      user_agent: navigator.userAgent,
    }
    const local = [...readLocalEvents(), e].slice(-MAX_LOCAL)
    try {
      localStorage.setItem(KEY, JSON.stringify(local))
    } catch {
      /* storage full: remote logging still works */
    }
    queue.push(e)
    scheduleFlush()
    if (import.meta.env.DEV) {
      const out = level === 'error' ? console.error : level === 'warn' ? console.warn : console.info
      out(`[${event}]`, message ?? '', e.data ?? '')
    }
  } catch {
    /* never let logging break the app */
  }
}

let installed = false

/** Catch anything that escapes our own error handling, and log the device's capabilities. */
export function installDebugLogging(storage: string) {
  if (installed) return
  installed = true
  window.addEventListener('error', (e) =>
    logEvent('error', 'uncaught_error', { error: e.error ?? e.message, source: e.filename, line: e.lineno }, e.message),
  )
  window.addEventListener('unhandledrejection', (e) =>
    logEvent('error', 'unhandled_rejection', { reason: e.reason }, String(e.reason?.message ?? e.reason)),
  )
  // Send what's queued before the tab goes to the background or closes.
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && void flush())

  logEvent('info', 'app_start', {
    storage,
    remoteLogging,
    secureContext: window.isSecureContext,
    camera: typeof navigator.mediaDevices?.getUserMedia === 'function',
    mediaRecorder: typeof MediaRecorder !== 'undefined',
    indexedDB: typeof indexedDB !== 'undefined',
    screen: `${screen.width}x${screen.height}@${devicePixelRatio}`,
    language: navigator.language,
  })
}

/** A paste-ready report for an AI assistant or a bug ticket. */
export function debugReport(events = readLocalEvents()) {
  return [
    '## HomeScore debug report',
    `- App version: ${APP_VERSION}`,
    `- Session: ${SESSION_ID}`,
    `- Remote logging: ${remoteLogging ? 'Supabase (debug_events)' : 'off (local only)'}`,
    `- URL: ${location.href}`,
    `- User agent: ${navigator.userAgent}`,
    `- Generated: ${new Date().toISOString()}`,
    '',
    `### Events (${events.length}, oldest first)`,
    '```json',
    JSON.stringify(
      events.map(({ occurred_at, session_id, level, event, message, data, route }) => ({
        occurred_at,
        session_id,
        level,
        event,
        message,
        route,
        data,
      })),
      null,
      2,
    ),
    '```',
  ].join('\n')
}
