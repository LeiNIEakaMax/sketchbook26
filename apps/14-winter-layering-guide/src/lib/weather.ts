import type { Place, Weather } from "@/data/types"

// Open-Meteo: free, no key. The forecast API covers the recent past (about
// three months) and the coming days; older dates come from the archive API.
const FORECAST = "https://api.open-meteo.com/v1/forecast"
const ARCHIVE = "https://archive-api.open-meteo.com/v1/archive"
const GEOCODE = "https://geocoding-api.open-meteo.com/v1/search"
const HOURLY = [
  "temperature_2m",
  "apparent_temperature",
  "precipitation",
  "rain",
  "snowfall",
  "cloud_cover",
  "wind_speed_10m",
  "wind_direction_10m",
  "is_day",
]

/** Weather for the hour nearest `start` (local YYYY-MM-DDTHH:mm) at `place`. */
export async function fetchWeather(place: Place, start: string): Promise<Weather> {
  const date = start.slice(0, 10)
  const daysAgo = (Date.now() - new Date(start).getTime()) / 86_400_000
  const base = daysAgo > 80 ? ARCHIVE : FORECAST
  const params = new URLSearchParams({
    latitude: place.lat.toFixed(4),
    longitude: place.lon.toFixed(4),
    hourly: HOURLY.join(","),
    start_date: date,
    end_date: date,
    timezone: "auto",
  })
  const res = await fetch(`${base}?${params}`)
  if (!res.ok) throw new Error(`Weather service answered ${res.status}`)
  const json = await res.json()
  const h = json.hourly
  if (!h?.time?.length) throw new Error("No weather for that day yet")

  const d = new Date(start)
  const hour = Math.min(23, d.getHours() + (d.getMinutes() >= 30 ? 1 : 0))
  const i = Math.min(hour, h.time.length - 1)
  const val = (k: string): number | null => (h[k]?.[i] ?? null)

  const rain = val("rain") ?? 0
  const snow = val("snowfall") ?? 0
  const cloud = val("cloud_cover") ?? 0
  const wind = val("wind_speed_10m") ?? 0
  const isDay = (val("is_day") ?? 1) === 1
  const conditions: string[] = []
  if (snow >= 0.5) conditions.push("snow")
  else if (snow > 0) conditions.push("light snow")
  if (rain >= 0.1) conditions.push("rain")
  if (cloud >= 70) conditions.push("cloudy")
  else if (cloud <= 30) conditions.push(isDay ? "sunny" : "clear")
  else conditions.push("clear")
  if (wind >= 25) conditions.push("windy")

  const round = (n: number | null) => (n == null ? null : Math.round(n))
  return {
    temp: round(val("temperature_2m")),
    feels: round(val("apparent_temperature")),
    windSpeed: round(wind),
    windDir: round(val("wind_direction_10m")),
    conditions,
    isDay,
    edited: [],
  }
}

export async function searchPlaces(name: string): Promise<Place[]> {
  const params = new URLSearchParams({ name, count: "6", language: "en", format: "json" })
  const res = await fetch(`${GEOCODE}?${params}`)
  if (!res.ok) throw new Error(`Place search answered ${res.status}`)
  const json = await res.json()
  return (json.results ?? []).map((r: { name: string; admin1?: string; country?: string; latitude: number; longitude: number }) => ({
    name: [r.name, r.admin1, r.country].filter(Boolean).join(", "),
    lat: r.latitude,
    lon: r.longitude,
  }))
}

export function currentPosition(): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator) || !window.isSecureContext) {
      reject(new Error("This address can't use your location. Search for a place instead."))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ name: "My location", lat: p.coords.latitude, lon: p.coords.longitude }),
      () => reject(new Error("Location is off. Search for a place instead.")),
      { timeout: 10_000, maximumAge: 10 * 60_000 },
    )
  })
}

const DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]
export function compass(deg: number | null | undefined) {
  if (deg == null) return ""
  return DIRS[Math.round(deg / 45) % 8]
}
