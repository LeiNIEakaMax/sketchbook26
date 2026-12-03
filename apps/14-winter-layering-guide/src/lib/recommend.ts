import { GROUPS, type Gear, type GearType, type Group, type Run, type Weather } from "@/data/types"

export const MIN_RUNS = 3
const HARD = new Set(["tempo", "hill", "race"])

export interface Conditions {
  weather: Weather
  effort?: string
}

export interface GroupSuggestion {
  group: Group
  gear: string[]
  /** "just-right": worn on the closest run rated just right. "most-worn": no ratings, so the most common outfit. */
  basis: "just-right" | "most-worn" | null
  from: Run | null
  cold: Run[]
  warm: Run[]
}

export interface Suggestion {
  similar: Run[]
  groups: GroupSuggestion[]
}

function distance(run: Run, c: Conditions) {
  const a = run.weather
  const b = c.weather
  const fa = a.feels ?? a.temp ?? 0
  const fb = b.feels ?? b.temp ?? 0
  const has = (w: Weather, tags: string[]) => w.conditions.some((x) => tags.includes(x))
  const wet = ["rain", "snow", "light snow"]
  let d = Math.abs(fa - fb)
  if (has(a, ["windy"]) !== has(b, ["windy"])) d += 2
  if (has(a, wet) !== has(b, wet)) d += 2
  if (a.isDay !== b.isDay) d += 1.5
  if (c.effort && HARD.has(run.effort) !== HARD.has(c.effort)) d += 1.5
  return d
}

function feels(w: Weather) {
  return w.feels ?? w.temp
}

/** Swap each worn item for your most-worn non-archived item of the same type. */
function byType(gearIds: string[], gear: Gear[], runs: Run[]) {
  const count = new Map<string, number>()
  for (const r of runs) for (const g of r.gear) count.set(g, (count.get(g) ?? 0) + 1)
  const byId = new Map(gear.map((g) => [g.id, g]))
  return gearIds.map((id) => {
    const typeId = byId.get(id)?.typeId
    const options = gear.filter((g) => g.typeId === typeId && !g.archived)
    options.sort((x, y) => (count.get(y.id) ?? 0) - (count.get(x.id) ?? 0))
    return options[0]?.id ?? id
  })
}

export function suggest(c: Conditions, runs: Run[], gear: Gear[], types: GearType[]): Suggestion | null {
  const target = feels(c.weather)
  if (target == null) return null
  const done = runs.filter((r) => r.status === "done" && feels(r.weather) != null)
  if (done.length < MIN_RUNS) return null

  const near = (range: number) => done.filter((r) => Math.abs(feels(r.weather)! - target) <= range)
  let similar = near(3)
  if (similar.length < MIN_RUNS) similar = near(5)
  if (!similar.length) return { similar: [], groups: [] }
  similar = similar.sort((a, b) => distance(a, c) - distance(b, c)).slice(0, 8)

  const zoneOf = new Map(types.map((t) => [t.id, t.zone]))
  const gearZone = new Map(gear.map((g) => [g.id, zoneOf.get(g.typeId)]))
  const inGroup = (run: Run, group: Group) => {
    const zones = GROUPS.find((g) => g.id === group)!.zones
    return run.gear.filter((id) => zones.includes(gearZone.get(id)!))
  }

  const groups = GROUPS.map(({ id }): GroupSuggestion => {
    const rated = similar.filter((r) => r.ratings[id] != null)
    const cold = rated.filter((r) => r.ratings[id]! <= 2)
    const warm = rated.filter((r) => r.ratings[id]! >= 4)
    const right = rated.find((r) => r.ratings[id] === 3)
    if (right) return { group: id, gear: byType(inGroup(right, id), gear, runs), basis: "just-right", from: right, cold, warm }
    // No "just right" in this group: fall back to the outfit worn most often.
    const tally = new Map<string, { n: number; run: Run }>()
    for (const r of similar) {
      const key = inGroup(r, id).sort().join("|")
      if (!key) continue
      const t = tally.get(key)
      tally.set(key, { n: (t?.n ?? 0) + 1, run: t?.run ?? r })
    }
    const best = [...tally.values()].sort((a, b) => b.n - a.n)[0]
    if (!best) return { group: id, gear: [], basis: null, from: null, cold, warm }
    return { group: id, gear: byType(inGroup(best.run, id), gear, runs), basis: "most-worn", from: best.run, cold, warm }
  })

  return { similar, groups }
}
