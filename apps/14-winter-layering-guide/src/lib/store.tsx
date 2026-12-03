import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react"
import sample from "@/data/sample.json"
import type { Data, Gear, GearType, Place, Run } from "@/data/types"

// The insider demo keeps everything in memory: edits work until a reload.
// Saving comes later with accounts.
const initial = sample as Data

const PLACE_KEY = "layering-guide:place"
function loadPlace(): Place | null {
  try {
    const raw = localStorage.getItem(PLACE_KEY)
    return raw ? (JSON.parse(raw) as Place) : null
  } catch {
    return null
  }
}

interface Store extends Data {
  place: Place | null
  setPlace: (p: Place | null) => void
  saveRun: (run: Run) => void
  deleteRun: (id: string) => void
  addType: (t: GearType) => void
  saveGear: (g: Gear) => void
  reset: () => void
  gearById: Map<string, Gear>
  typeById: Map<string, GearType>
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(initial)
  const [place, setPlaceState] = useState<Place | null>(loadPlace)

  const setPlace = useCallback((p: Place | null) => {
    setPlaceState(p)
    try {
      if (p) localStorage.setItem(PLACE_KEY, JSON.stringify(p))
      else localStorage.removeItem(PLACE_KEY)
    } catch {
      /* private mode: remember for this visit only */
    }
  }, [])

  const store = useMemo<Store>(() => {
    const upsert = <T extends { id: string }>(list: T[], item: T) =>
      list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list]
    return {
      ...data,
      place,
      setPlace,
      saveRun: (run) =>
        setData((d) => ({ ...d, runs: upsert(d.runs, run).sort((a, b) => b.start.localeCompare(a.start)) })),
      deleteRun: (id) => setData((d) => ({ ...d, runs: d.runs.filter((r) => r.id !== id) })),
      addType: (t) => setData((d) => ({ ...d, types: [...d.types, t] })),
      saveGear: (g) => setData((d) => ({ ...d, gear: upsert(d.gear, g) })),
      reset: () => setData(initial),
      gearById: new Map(data.gear.map((g) => [g.id, g])),
      typeById: new Map(data.types.map((t) => [t.id, t])),
    }
  }, [data, place, setPlace])

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error("useStore outside StoreProvider")
  return s
}

/** Zone of a gear item, via its type. */
export function useZoneOf() {
  const { gearById, typeById } = useStore()
  return (id: string) => typeById.get(gearById.get(id)?.typeId ?? "")?.zone
}
