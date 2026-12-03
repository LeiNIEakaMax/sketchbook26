import { Moon, Sun } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { CONDITIONS, type Weather } from "@/data/types"
import { compass } from "@/lib/weather"

type NumKey = "temp" | "feels" | "windSpeed"

export function WeatherFields({ weather, onChange }: { weather: Weather; onChange: (w: Weather) => void }) {
  const edit = (patch: Partial<Weather>, key: string) =>
    onChange({ ...weather, ...patch, edited: weather.edited.includes(key) ? weather.edited : [...weather.edited, key] })

  const num = (key: NumKey, label: string, unit: string) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`w-${key}`} className="text-xs text-muted-foreground">
        {label}
        {weather.edited.includes(key) && <Badge variant="outline" className="px-1 py-0 text-[10px]">edited</Badge>}
      </Label>
      <div className="relative">
        <Input
          id={`w-${key}`}
          type="number"
          inputMode="decimal"
          value={weather[key] ?? ""}
          onChange={(e) => edit({ [key]: e.target.value === "" ? null : Number(e.target.value) }, key)}
          className="pr-12 tabular-nums"
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">{unit}</span>
      </div>
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-3">
        {num("temp", "Temp", "°C")}
        {num("feels", "Feels like", "°C")}
        {num("windSpeed", `Wind ${compass(weather.windDir)}`.trim(), "km/h")}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label className="text-xs text-muted-foreground">
          Conditions
          {weather.edited.includes("conditions") && <Badge variant="outline" className="px-1 py-0 text-[10px]">edited</Badge>}
        </Label>
        <ToggleGroup
          type="multiple"
          variant="outline"
          size="sm"
          spacing={2}
          value={weather.conditions}
          onValueChange={(v) => edit({ conditions: v }, "conditions")}
          className="w-full flex-wrap"
        >
          {CONDITIONS.map((c) => (
            <ToggleGroupItem key={c} value={c} className="flex-none px-3 capitalize data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
              {c}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label className="text-xs text-muted-foreground">Light</Label>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={weather.isDay ? "day" : "night"}
          onValueChange={(v) => v && edit({ isDay: v === "day" }, "isDay")}
          className="w-fit"
        >
          <ToggleGroupItem value="day" className="px-4 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
            <Sun /> Day
          </ToggleGroupItem>
          <ToggleGroupItem value="night" className="px-4 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
            <Moon /> Night
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
    </div>
  )
}

export function weatherSummary(w: Weather) {
  const parts = []
  if (w.temp != null) parts.push(`${w.temp}°C`)
  if (w.feels != null) parts.push(`feels ${w.feels}°C`)
  return parts.join(", ")
}
