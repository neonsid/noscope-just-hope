import { Bug, Copy, Database, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button, Card, Chip, Screen } from '../components/ui'
import {
  APP_VERSION,
  clearLocalEvents,
  debugReport,
  logEvent,
  readLocalEvents,
  remoteLogging,
  SESSION_ID,
  type Level,
} from '../lib/debug'
import { cx } from '../lib/util'

const LEVEL_STYLE: Record<Level, string> = {
  info: 'bg-slate-100 text-slate-600',
  warn: 'bg-amber-100 text-amber-800',
  error: 'bg-red-100 text-red-700',
}

export function DebugPage() {
  const [events, setEvents] = useState(readLocalEvents)
  const [filter, setFilter] = useState<Level | 'all'>('all')
  const [open, setOpen] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const refresh = () => setEvents(readLocalEvents())

  const shown = events.filter((e) => filter === 'all' || e.level === filter).reverse()
  const counts = { error: 0, warn: 0, info: 0 }
  events.forEach((e) => counts[e.level]++)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(debugReport(events))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard needs a secure context; fall back to showing the text.
      prompt('Copy this debug report:', debugReport(events))
    }
  }

  return (
    <Screen title="Debug log" subtitle={`v${APP_VERSION}`} back="/">
      <Card className="space-y-1.5 text-sm">
        <div className="flex items-center gap-2">
          <Database size={16} className={remoteLogging ? 'text-emerald-600' : 'text-slate-400'} />
          {remoteLogging ? (
            <span>
              Sending to Supabase <code className="text-xs">debug_events</code>
            </span>
          ) : (
            <span>Supabase not configured: events are kept on this device only</span>
          )}
        </div>
        <p className="text-xs text-slate-500">
          Session <code>{SESSION_ID}</code>
        </p>
      </Card>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button onClick={copy}>
          <Copy size={16} /> {copied ? 'Copied' : 'Copy for AI'}
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            logEvent('info', 'debug_test', { note: 'Test event from the debug page' })
            refresh()
          }}
        >
          <Bug size={16} /> Test event
        </Button>
      </div>

      <div className="mt-5 mb-2 flex flex-wrap items-center gap-2">
        {(['all', 'error', 'warn', 'info'] as const).map((l) => (
          <Chip key={l} active={filter === l} onClick={() => setFilter(l)}>
            {l === 'all' ? `All ${events.length}` : `${l} ${counts[l]}`}
          </Chip>
        ))}
        <button
          className="ml-auto rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-red-600"
          aria-label="Clear local log"
          onClick={() => {
            if (confirm('Clear the debug log on this device? Events already sent to Supabase are kept.')) {
              clearLocalEvents()
              refresh()
            }
          }}
        >
          <Trash2 size={16} />
        </button>
      </div>

      {shown.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-400">No events</p>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
          {shown.map((e) => (
            <li key={e.id}>
              <button
                className="flex w-full items-start gap-2 px-3 py-2.5 text-left"
                onClick={() => setOpen(open === e.id ? null : e.id)}
              >
                <span
                  className={cx('mt-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase', LEVEL_STYLE[e.level])}
                >
                  {e.level}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-xs font-semibold">{e.event}</span>
                  <span className="block truncate text-xs text-slate-500">
                    {new Date(e.occurred_at).toLocaleTimeString()} · {e.route}
                    {e.message && ` · ${e.message}`}
                  </span>
                </span>
              </button>
              {open === e.id && (
                <pre className="overflow-x-auto bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-700">
                  {JSON.stringify(e.data, null, 2)}
                </pre>
              )}
            </li>
          ))}
        </ul>
      )}
    </Screen>
  )
}
