export type Zone = "upper" | "legs" | "head" | "neck" | "hands"
export type Group = "upper" | "legs" | "extremities"

export const ZONES: { id: Zone; label: string; group: Group }[] = [
  { id: "upper", label: "Upper body", group: "upper" },
  { id: "legs", label: "Legs", group: "legs" },
  { id: "head", label: "Head", group: "extremities" },
  { id: "neck", label: "Neck", group: "extremities" },
  { id: "hands", label: "Hands", group: "extremities" },
]

export const GROUPS: { id: Group; label: string; zones: Zone[] }[] = [
  { id: "upper", label: "Upper body", zones: ["upper"] },
  { id: "legs", label: "Legs", zones: ["legs"] },
  { id: "extremities", label: "Head + hands", zones: ["head", "neck", "hands"] },
]

export const CONDITIONS = ["clear", "sunny", "cloudy", "rain", "light snow", "snow", "windy"] as const

export const EFFORTS = ["easy", "tempo", "LSD", "hill", "trail", "race"]

export const RATINGS = [
  { value: 1, label: "Too cold", short: "Cold" },
  { value: 2, label: "A bit cold", short: "Cool" },
  { value: 3, label: "Just right", short: "Right" },
  { value: 4, label: "A bit warm", short: "Warm" },
  { value: 5, label: "Too warm", short: "Hot" },
]

export interface GearType {
  id: string
  name: string
  zone: Zone
}

export interface Gear {
  id: string
  name: string
  typeId: string
  archived?: boolean
}

export interface Place {
  name: string
  lat: number
  lon: number
}

/** Field names in `edited` were changed by hand after the weather service filled them. */
export interface Weather {
  temp: number | null
  feels: number | null
  conditions: string[]
  windSpeed?: number | null
  windDir?: number | null
  isDay: boolean
  edited: string[]
}

export interface Run {
  id: string
  name: string
  /** Local date and time, YYYY-MM-DDTHH:mm */
  start: string
  effort: string
  place?: Place
  weather: Weather
  gear: string[]
  ratings: Partial<Record<Group, number>>
  note: string
  status: "in-progress" | "done"
}

export interface Data {
  types: GearType[]
  gear: Gear[]
  runs: Run[]
}
