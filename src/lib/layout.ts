import type { Room } from '../types'
import { DEFAULT_HEIGHT, PLACEHOLDER_SIZE } from './constants'

export interface PlacedRoom {
  room: Room
  x: number
  y: number
  w: number
  d: number
  h: number
  /** True when the room has no confirmed dimensions and is drawn at a placeholder size. */
  estimated: boolean
}

export interface FloorLayout {
  rooms: PlacedRoom[]
  width: number
  depth: number
}

/**
 * Schematic layout: rooms are packed left to right in rows, walls touching.
 * We only know each room's size, not where it sits, so the plan says so.
 */
export function layoutFloor(rooms: Room[]): FloorLayout {
  const sized = rooms.map((room) => ({
    room,
    w: room.dimensions?.length || PLACEHOLDER_SIZE,
    d: room.dimensions?.width || PLACEHOLDER_SIZE,
    h: room.dimensions?.height || DEFAULT_HEIGHT,
    estimated: !room.dimensions,
  }))
  if (sized.length === 0) return { rooms: [], width: 0, depth: 0 }

  const area = sized.reduce((s, r) => s + r.w * r.d, 0)
  const rowLimit = Math.max(Math.sqrt(area) * 1.4, ...sized.map((r) => r.w))

  const placed: PlacedRoom[] = []
  let x = 0
  let y = 0
  let rowDepth = 0
  let width = 0
  for (const r of sized) {
    if (x > 0 && x + r.w > rowLimit + 0.01) {
      x = 0
      y += rowDepth
      rowDepth = 0
    }
    placed.push({ ...r, x, y })
    x += r.w
    rowDepth = Math.max(rowDepth, r.d)
    width = Math.max(width, x)
  }
  return { rooms: placed, width, depth: y + rowDepth }
}
