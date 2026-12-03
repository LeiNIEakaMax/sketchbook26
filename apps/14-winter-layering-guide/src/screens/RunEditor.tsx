import { useEffect, useMemo, useRef, useState } from "react"
import { Loader2, RefreshCw, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { OutfitPicker } from "@/components/OutfitPicker"
import { PlacePicker } from "@/components/PlacePicker"
import { layersFor, Silhouette } from "@/components/Silhouette"
import { SuggestionCard } from "@/components/SuggestionCard"
import { WeatherFields } from "@/components/WeatherFields"
import { EFFORTS, GROUPS, RATINGS, type Group, type Run } from "@/data/types"
import { suggest } from "@/lib/recommend"
import { useStore, useZoneOf } from "@/lib/store"
import { cn } from "@/lib/utils"
import { fetchWeather } from "@/lib/weather"
import { ratingColor } from "@/components/RatingDots"

interface Props {
  run: Run
  isNew: boolean
  onDone: () => void
  onOpenRun: (id: string) => void
}

export function RunEditor({ run, isNew, onDone, onOpenRun }: Props) {
  const store = useStore()
  const zoneOf = useZoneOf()
  const [draft, setDraft] = useState<Run>(run)
  const [loading, setLoading] = useState(false)
  const [weatherError, setWeatherError] = useState("")
  const [confirmDelete, setConfirmDelete] = useState(false)
  const autoDressed = useRef(!isNew || run.gear.length > 0)
  const set = (patch: Partial<Run>) => setDraft((d) => ({ ...d, ...patch }))

  useEffect(() => setDraft(run), [run])

  const loadWeather = async (force = false) => {
    if (!draft.place) return
    if (!force && draft.weather.edited.length) return
    setLoading(true)
    setWeatherError("")
    try {
      const w = await fetchWeather(draft.place, draft.start)
      setDraft((d) => ({ ...d, weather: w }))
    } catch (e) {
      setWeatherError(`${(e as Error).message}. Type the values in instead.`)
    } finally {
      setLoading(false)
    }
  }

  // Look the weather up again when the place or start hour changes, unless edited by hand.
  const hourKey = `${draft.place?.lat},${draft.place?.lon},${draft.start.slice(0, 13)}`
  useEffect(() => {
    if (isNew || draft.weather.temp == null) loadWeather()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hourKey])

  const suggestion = useMemo(
    () => suggest({ weather: draft.weather, effort: draft.effort }, store.runs.filter((r) => r.id !== draft.id), store.gear, store.types),
    [draft.weather, draft.effort, draft.id, store.runs, store.gear, store.types],
  )
  const suggestedIds = useMemo(() => new Set(suggestion?.groups.flatMap((g) => g.gear) ?? []), [suggestion])
  const wearSuggestion = () => set({ gear: [...suggestedIds] })

  // A new run starts dressed in the suggestion, once.
  useEffect(() => {
    if (!autoDressed.current && suggestedIds.size) {
      autoDressed.current = true
      setDraft((d) => (d.gear.length ? d : { ...d, gear: [...suggestedIds] }))
    }
  }, [suggestedIds])

  const rated = Object.keys(draft.ratings).length > 0
  const save = () => {
    store.saveRun({ ...draft, status: rated ? "done" : "in-progress" })
    onDone()
  }
  const rate = (g: Group, v: number) => {
    const ratings = { ...draft.ratings }
    if (ratings[g] === v) delete ratings[g]
    else ratings[g] = v
    set({ ratings })
  }
  const efforts = EFFORTS.includes(draft.effort) ? EFFORTS : [...EFFORTS, draft.effort]

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{isNew ? "New run" : draft.name || "Run"}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="run-name">Name</Label>
            <Input id="run-name" value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="optional" autoComplete="off" />
          </div>
          <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-[1fr_auto] min-[420px]:gap-3">
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor="run-start">Start</Label>
              <Input id="run-start" type="datetime-local" value={draft.start} onChange={(e) => e.target.value && set({ start: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Effort</Label>
              <Select value={draft.effort} onValueChange={(v) => set({ effort: v })}>
                <SelectTrigger className="w-full capitalize min-[420px]:w-28">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {efforts.map((e) => (
                    <SelectItem key={e} value={e} className="capitalize">
                      {e}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>Weather</CardTitle>
          <div className="flex min-w-0 items-center gap-1">
            <PlacePicker
              place={draft.place}
              onChange={(p) => {
                store.setPlace(p)
                setDraft((d) => ({ ...d, place: p, weather: { ...d.weather, edited: [] } }))
              }}
            />
            <Button variant="ghost" size="icon" onClick={() => loadWeather(true)} disabled={!draft.place || loading} aria-label="Look up the weather again" title="Look up the weather again">
              {loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {weatherError && <p className="text-sm text-destructive">{weatherError}</p>}
          {!draft.place && <p className="text-sm text-muted-foreground">Set a location to fill this in, or type the values.</p>}
          <WeatherFields weather={draft.weather} onChange={(weather) => set({ weather })} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Suggested</CardTitle>
        </CardHeader>
        <CardContent>
          <SuggestionCard suggestion={suggestion} onUse={suggestedIds.size ? wearSuggestion : undefined} onOpenRun={onOpenRun} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Outfit</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-[88px_1fr] gap-4">
          <div className="sticky top-16 h-56 self-start">
            <Silhouette layers={layersFor(draft.gear, zoneOf)} />
          </div>
          <OutfitPicker value={draft.gear} onChange={(gear) => set({ gear })} suggested={suggestedIds} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>After the run</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {GROUPS.map((g) => (
            <div key={g.id} className="flex flex-col gap-1.5">
              <Label>{g.label}</Label>
              <div className="grid grid-cols-5 gap-1" role="radiogroup" aria-label={g.label}>
                {RATINGS.map((r) => {
                  const on = draft.ratings[g.id] === r.value
                  return (
                    <button
                      key={r.value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => rate(g.id, r.value)}
                      className={cn(
                        "flex min-h-11 flex-col items-center justify-center gap-1 rounded-md border px-1 py-1.5 text-[11px] leading-tight transition-colors",
                        on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
                      )}
                    >
                      <span className={cn("size-2 rounded-full", ratingColor(r.value))} />
                      {r.label}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="run-note">Note</Label>
            <Textarea id="run-note" value={draft.note} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. fingers cold for the first 2 km" />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2 pb-4">
        <Button size="lg" onClick={save}>
          {rated ? "Save run" : "Save, rate after the run"}
        </Button>
        {!isNew &&
          (confirmDelete ? (
            <div className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm">
              <span className="truncate">Delete “{draft.name || "this run"}”?</span>
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                  Keep
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    store.deleteRun(draft.id)
                    onDone()
                  }}
                >
                  Delete run
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="ghost" onClick={() => setConfirmDelete(true)} className="text-muted-foreground">
              <Trash2 /> Delete run
            </Button>
          ))}
      </div>
    </div>
  )
}
