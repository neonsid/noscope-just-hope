import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button, inputClass } from '../../components/ui'
import { DEFAULT_HEIGHT } from '../../lib/constants'
import { cx, fmtArea, fromDisplay, toDisplay } from '../../lib/util'
import { useStore } from '../../store'
import type { Home, Room, Units } from '../../types'

type LenKey = 'length' | 'width' | 'height'

// Sanity limits in metres: catches typos like 42 instead of 4.2.
const LIMITS: Record<LenKey, [number, number]> = { length: [0.5, 30], width: [0.5, 30], height: [1.5, 6] }
const LABELS: Record<LenKey, string> = { length: 'Length', width: 'Width', height: 'Ceiling height' }

const show = (m: number | undefined, units: Units) => (m === undefined ? '' : String(+toDisplay(m, units).toFixed(2)))

export function DimsStep({ home, room, onSaved }: { home: Home; room: Room; onSaved: () => void }) {
  const { updateRoom, updateHome } = useStore()
  const units = home.units
  const d = room.dimensions
  const [values, setValues] = useState<Record<LenKey, string>>({
    length: show(d?.length, units),
    width: show(d?.width, units),
    height: show(d?.height ?? DEFAULT_HEIGHT, units),
  })
  const [doors, setDoors] = useState(d?.doors ?? 1)
  const [windows, setWindows] = useState(d?.windows ?? 1)
  const [touched, setTouched] = useState(false)

  const metres = (k: LenKey) => {
    const n = parseFloat(values[k].replace(',', '.'))
    return Number.isFinite(n) ? fromDisplay(n, units) : NaN
  }
  const errorFor = (k: LenKey) => {
    const m = metres(k)
    if (Number.isNaN(m)) return 'Required'
    const [lo, hi] = LIMITS[k]
    if (m < lo || m > hi) return `Between ${show(lo, units)} and ${show(hi, units)} ${units}`
    return null
  }
  const valid = (['length', 'width', 'height'] as LenKey[]).every((k) => !errorFor(k))

  const switchUnits = (next: Units) => {
    if (next === units) return
    // Convert what's typed so the numbers keep meaning the same lengths.
    setValues((prev) => {
      const out = { ...prev }
      for (const k of Object.keys(prev) as LenKey[]) {
        const n = parseFloat(prev[k].replace(',', '.'))
        if (Number.isFinite(n)) out[k] = show(fromDisplay(n, units), next)
      }
      return out
    })
    updateHome(home.id, (h) => ({ ...h, units: next }))
  }

  const save = () => {
    setTouched(true)
    if (!valid) return
    updateRoom(home.id, room.id, {
      dimensions: { length: metres('length'), width: metres('width'), height: metres('height'), doors, windows },
    })
    onSaved()
  }

  const area = valid ? metres('length') * metres('width') : null

  return (
    <div className="flex flex-1 flex-col px-4 py-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Confirm dimensions</h2>
          <p className="mt-1 text-sm text-slate-500">Measure with a tape or laser measure and enter what you get.</p>
        </div>
        <div className="flex shrink-0 rounded-xl bg-slate-200/70 p-1">
          {(['m', 'ft'] as Units[]).map((u) => (
            <button
              key={u}
              onClick={() => switchUnits(u)}
              className={cx(
                'rounded-lg px-3 py-1.5 text-sm font-semibold transition',
                units === u ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500',
              )}
            >
              {u}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        {(['length', 'width', 'height'] as LenKey[]).map((k) => {
          const err = touched || values[k] ? errorFor(k) : null
          return (
            <label key={k} className={cx('block', k === 'height' && 'col-span-2')}>
              <span className="mb-1.5 block text-sm font-medium text-slate-700">{LABELS[k]}</span>
              <div className="relative">
                <input
                  inputMode="decimal"
                  className={cx(inputClass, 'pr-10', err && 'ring-red-300')}
                  value={values[k]}
                  placeholder="0.0"
                  onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))}
                />
                <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-slate-400">
                  {units}
                </span>
              </div>
              {err && <span className="mt-1 block text-xs text-red-600">{err}</span>}
            </label>
          )
        })}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Stepper label="Doors" value={doors} onChange={setDoors} />
        <Stepper label="Windows" value={windows} onChange={setWindows} />
      </div>

      <div className="mt-4 rounded-xl bg-slate-100 p-3 text-sm text-slate-600">
        {area !== null ? (
          <>
            Floor area <span className="font-semibold text-slate-900">{fmtArea(area, units)}</span>
          </>
        ) : (
          'Floor area will appear here'
        )}
        <span className="mt-0.5 block text-xs text-slate-500">
          Dimensions confirmed by you, not measured by the app.
        </span>
      </div>

      <div className="mt-auto pt-6">
        <Button block onClick={save} disabled={touched && !valid}>
          Save and continue
        </Button>
      </div>
    </div>
  )
}

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      <div className="flex items-center justify-between rounded-xl bg-white p-1.5 ring-1 ring-slate-200">
        <button
          className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-30"
          onClick={() => onChange(Math.max(0, value - 1))}
          disabled={value <= 0}
          aria-label={`Fewer ${label.toLowerCase()}`}
        >
          <Minus size={16} />
        </button>
        <span className="text-base font-semibold tabular-nums">{value}</span>
        <button
          className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-30"
          onClick={() => onChange(Math.min(12, value + 1))}
          disabled={value >= 12}
          aria-label={`More ${label.toLowerCase()}`}
        >
          <Plus size={16} />
        </button>
      </div>
    </div>
  )
}
