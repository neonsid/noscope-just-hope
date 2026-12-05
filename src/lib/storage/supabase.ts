import type { SupabaseClient } from '@supabase/supabase-js'
import type { Home, Room } from '../../types'
import { logEvent } from '../debug'
import { roomStatus } from '../status'
import { localRepository } from './local'
import type { HomeRepository } from './repository'

interface HomeRow {
  id: string
  name: string
  home_type: Home['homeType']
  units: Home['units']
  created_at: string
  updated_at: string
}
interface FloorRow {
  id: string
  home_id: string
  name: string
  level: number
}
interface RoomRow {
  id: string
  home_id: string
  floor_id: string
  name: string
  type: Room['type']
  status: string
  capture: Room['capture']
  dimensions: Room['dimensions']
  answers: Room['answers']
  created_at: string
  updated_at: string
}

/**
 * Supabase-backed repository (tables in supabase/schema.sql). Every save is also
 * written to localStorage, and loads fall back to it if the network fails, so the
 * demo keeps working on bad venue wifi.
 */
export function createSupabaseRepository(db: SupabaseClient): HomeRepository {
  const check = <T>(res: { data: T | null; error: { message: string } | null }): T => {
    if (res.error) throw new Error(res.error.message)
    return res.data as T
  }

  return {
    label: 'Supabase',

    async load() {
      try {
        const [homes, floors, rooms] = await Promise.all([
          db
            .from('homes')
            .select('*')
            .order('created_at', { ascending: false })
            .then(check<HomeRow[]>),
          db
            .from('floors')
            .select('*')
            .order('level')
            .then(check<FloorRow[]>),
          db
            .from('rooms')
            .select('*')
            .order('created_at')
            .then(check<RoomRow[]>),
        ])
        const result: Home[] = homes.map((h) => ({
          id: h.id,
          name: h.name,
          homeType: h.home_type,
          units: h.units,
          createdAt: h.created_at,
          updatedAt: h.updated_at,
          floors: floors.filter((f) => f.home_id === h.id).map((f) => ({ id: f.id, name: f.name, level: f.level })),
          rooms: rooms
            .filter((r) => r.home_id === h.id)
            .map((r) => ({
              id: r.id,
              floorId: r.floor_id,
              name: r.name,
              type: r.type,
              capture: r.capture,
              dimensions: r.dimensions,
              answers: r.answers ?? {},
              createdAt: r.created_at,
              updatedAt: r.updated_at,
            })),
        }))
        for (const h of result) await localRepository.save(h)
        return result
      } catch (err) {
        logEvent('warn', 'supabase_load_failed', { error: err }, 'Using the local copy instead')
        return localRepository.load()
      }
    },

    async save(home) {
      await localRepository.save(home)
      check(
        await db.from('homes').upsert({
          id: home.id,
          name: home.name,
          home_type: home.homeType,
          units: home.units,
          created_at: home.createdAt,
          updated_at: home.updatedAt,
        } satisfies HomeRow),
      )
      if (home.floors.length) {
        check(
          await db
            .from('floors')
            .upsert(
              home.floors.map((f) => ({ id: f.id, home_id: home.id, name: f.name, level: f.level }) satisfies FloorRow),
            ),
        )
      }
      if (home.rooms.length) {
        check(
          await db.from('rooms').upsert(
            home.rooms.map(
              (r) =>
                ({
                  id: r.id,
                  home_id: home.id,
                  floor_id: r.floorId,
                  name: r.name,
                  type: r.type,
                  status: roomStatus(r).status,
                  capture: r.capture,
                  dimensions: r.dimensions,
                  answers: r.answers,
                  created_at: r.createdAt,
                  updated_at: r.updatedAt,
                }) satisfies RoomRow,
            ),
          ),
        )
      }
      // Remove rooms and floors deleted in the app.
      const roomIds = home.rooms.map((r) => r.id)
      const floorIds = home.floors.map((f) => f.id)
      let delRooms = db.from('rooms').delete().eq('home_id', home.id)
      if (roomIds.length) delRooms = delRooms.not('id', 'in', `(${roomIds.join(',')})`)
      check(await delRooms)
      let delFloors = db.from('floors').delete().eq('home_id', home.id)
      if (floorIds.length) delFloors = delFloors.not('id', 'in', `(${floorIds.join(',')})`)
      check(await delFloors)
    },

    async remove(id) {
      await localRepository.remove(id)
      check(await db.from('homes').delete().eq('id', id))
    },
  }
}
