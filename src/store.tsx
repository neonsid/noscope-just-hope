import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { defaultFloorName } from './lib/constants'
import { logEvent } from './lib/debug'
import { createDemoHome } from './lib/demo'
import { repository } from './lib/storage/repository'
import { deleteVideo } from './lib/storage/videos'
import { now, uid } from './lib/util'
import type { Floor, Home, HomeType, Room, RoomType } from './types'

type SaveState = 'idle' | 'saving' | 'error'

interface Store {
  homes: Home[]
  loading: boolean
  saveState: SaveState
  storageLabel: string
  createHome(input: { name: string; homeType: HomeType; floorNames: string[] }): Home
  loadDemo(): Home
  updateHome(id: string, fn: (h: Home) => Home): void
  deleteHome(id: string): void
  addFloor(homeId: string): Floor
  addRoom(homeId: string, input: { name: string; type: RoomType; floorId: string }): Room
  updateRoom(homeId: string, roomId: string, patch: Partial<Room>): void
  deleteRoom(homeId: string, roomId: string): void
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [homes, setHomes] = useState<Home[]>([])
  const [loading, setLoading] = useState(true)
  const [saveState, setSaveState] = useState<SaveState>('idle')

  // The ref is the source of truth so back-to-back updates never see stale state.
  const homesRef = useRef<Home[]>([])
  const saveQueue = useRef<Promise<void>>(Promise.resolve())

  const commit = useCallback((next: Home[]) => {
    homesRef.current = next
    setHomes(next)
  }, [])

  const persist = useCallback((home: Home) => {
    setSaveState('saving')
    // Saves run one at a time so a slow network can't apply them out of order.
    saveQueue.current = saveQueue.current
      .then(() => repository.save(home))
      .then(() => setSaveState('idle'))
      .catch((err) => {
        logEvent('error', 'save_failed', { homeId: home.id, rooms: home.rooms.length, error: err })
        setSaveState('error')
      })
  }, [])

  const updateHome = useCallback(
    (id: string, fn: (h: Home) => Home) => {
      const current = homesRef.current.find((h) => h.id === id)
      if (!current) return
      const next = { ...fn(current), updatedAt: now() }
      commit(homesRef.current.map((h) => (h.id === id ? next : h)))
      persist(next)
    },
    [commit, persist],
  )

  const insertHome = useCallback(
    (home: Home) => {
      commit([home, ...homesRef.current])
      persist(home)
      logEvent('info', 'home_created', { homeId: home.id, floors: home.floors.length, rooms: home.rooms.length })
      return home
    },
    [commit, persist],
  )

  useEffect(() => {
    repository.load().then((h) => {
      // Keep anything created while loading (unlikely, but cheap to handle).
      const ids = new Set(homesRef.current.map((x) => x.id))
      commit([...homesRef.current, ...h.filter((x) => !ids.has(x.id))])
      setLoading(false)
    })
  }, [commit])

  const store = useMemo<Store>(
    () => ({
      homes,
      loading,
      saveState,
      storageLabel: repository.label,
      createHome({ name, homeType, floorNames }) {
        const t = now()
        return insertHome({
          id: uid(),
          name,
          homeType,
          units: 'm',
          floors: floorNames.map((n, level) => ({ id: uid(), name: n || defaultFloorName(level), level })),
          rooms: [],
          createdAt: t,
          updatedAt: t,
        })
      },
      loadDemo: () => insertHome(createDemoHome()),
      updateHome,
      deleteHome(id) {
        const home = homesRef.current.find((h) => h.id === id)
        home?.rooms.forEach((r) => deleteVideo(r.id).catch(() => {}))
        commit(homesRef.current.filter((h) => h.id !== id))
        saveQueue.current = saveQueue.current
          .then(() => repository.remove(id))
          .catch((err) => logEvent('error', 'delete_failed', { homeId: id, error: err }))
      },
      addFloor(homeId) {
        const home = homesRef.current.find((h) => h.id === homeId)
        const level = home ? Math.max(-1, ...home.floors.map((f) => f.level)) + 1 : 0
        const floor = { id: uid(), name: defaultFloorName(level), level }
        updateHome(homeId, (h) => ({ ...h, floors: [...h.floors, floor] }))
        return floor
      },
      addRoom(homeId, input) {
        const t = now()
        const room: Room = {
          id: uid(),
          ...input,
          capture: null,
          dimensions: null,
          answers: {},
          createdAt: t,
          updatedAt: t,
        }
        updateHome(homeId, (h) => ({ ...h, rooms: [...h.rooms, room] }))
        logEvent('info', 'room_added', { homeId, roomId: room.id, type: room.type })
        return room
      },
      updateRoom(homeId, roomId, patch) {
        updateHome(homeId, (h) => ({
          ...h,
          rooms: h.rooms.map((r) => (r.id === roomId ? { ...r, ...patch, updatedAt: now() } : r)),
        }))
      },
      deleteRoom(homeId, roomId) {
        deleteVideo(roomId).catch(() => {})
        updateHome(homeId, (h) => ({ ...h, rooms: h.rooms.filter((r) => r.id !== roomId) }))
      },
    }),
    [homes, loading, saveState, commit, insertHome, updateHome],
  )

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore must be used inside StoreProvider')
  return s
}

export function useHome(id: string | undefined) {
  const { homes } = useStore()
  return homes.find((h) => h.id === id)
}
