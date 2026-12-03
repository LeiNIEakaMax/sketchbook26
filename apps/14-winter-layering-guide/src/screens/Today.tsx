import { useEffect, useMemo, useState } from "react"
import { Loader2, Play, Star } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PlacePicker } from "@/components/PlacePicker"
import { layersFor, Silhouette } from "@/components/Silhouette"
import { SuggestionCard } from "@/components/SuggestionCard"
import type { Weather } from "@/data/types"
import { suggest } from "@/lib/recommend"
import { useStore, useZoneOf } from "@/lib/store"
import { formatDay, formatTime, nowLocal } from "@/lib/time"
import { compass, fetchWeather } from "@/lib/weather"

interface Props {
  onStart: () => void
  onOpenRun: (id: string) => void
}

export function Today({ onStart, onOpenRun }: Props) {
  const store = useStore()
  const zoneOf = useZoneOf()
  const [weather, setWeather] = useState<Weather | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!store.place) return
    let live = true
    setLoading(true)
    setError("")
    fetchWeather(store.place, nowLocal())
      .then((w) => live && setWeather(w))
      .catch(() => live && setError("The weather service didn't answer. Try again in a moment."))
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [store.place])

  const suggestion = useMemo(
    () => (weather ? suggest({ weather }, store.runs, store.gear, store.types) : null),
    [weather, store.runs, store.gear, store.types],
  )
  const outfit = suggestion?.groups.flatMap((g) => g.gear) ?? []
  const open = store.runs.filter((r) => r.status === "in-progress")

  return (
    <div className="flex flex-col gap-4">
      {open.map((r) => (
        <Card key={r.id} className="border-primary">
          <CardHeader>
            <CardTitle>Back from your run?</CardTitle>
            <CardDescription>
              {r.name || "Run"} · {formatDay(r.start)}, {formatTime(r.start)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => onOpenRun(r.id)}>
              <Star /> Rate how it felt
            </Button>
          </CardContent>
        </Card>
      ))}

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-2">
          <div className="flex flex-col gap-1.5">
            <CardTitle>Right now</CardTitle>
            <CardDescription>{formatDay(nowLocal())}</CardDescription>
          </div>
          <PlacePicker place={store.place} onChange={store.setPlace} />
        </CardHeader>
        <CardContent>
          {!store.place && <p className="text-sm text-muted-foreground">Set your location to see the weather and what to wear.</p>}
          {loading && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Checking the weather…
            </p>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
          {weather && !loading && (
            <div className="flex items-end gap-4">
              <div className="text-5xl font-semibold tracking-tight tabular-nums">{weather.temp}°</div>
              <div className="flex flex-col pb-1 text-sm text-muted-foreground">
                <span>Feels like {weather.feels}°C</span>
                <span>
                  <span className="capitalize">{weather.conditions.join(", ")}</span>
                  {weather.windSpeed != null && ` · wind ${compass(weather.windDir)} ${weather.windSpeed} km/h`}
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>What to wear</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-[88px_1fr] gap-4">
          <div className="h-56">
            <Silhouette layers={layersFor(outfit, zoneOf)} />
          </div>
          {weather ? (
            <SuggestionCard suggestion={suggestion} onOpenRun={onOpenRun} />
          ) : (
            <p className="text-sm text-muted-foreground">A suggestion shows here once the weather is in.</p>
          )}
        </CardContent>
      </Card>

      <Button size="lg" onClick={onStart}>
        <Play /> Start a run
      </Button>
    </div>
  )
}
