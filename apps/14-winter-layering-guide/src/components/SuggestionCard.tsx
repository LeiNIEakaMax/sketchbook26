import { Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { GROUPS, RATINGS } from "@/data/types"
import { MIN_RUNS, type Suggestion } from "@/lib/recommend"
import { useStore, useZoneOf } from "@/lib/store"
import { formatDay } from "@/lib/time"

export function SuggestionCard({ suggestion, onUse, onOpenRun }: { suggestion: Suggestion | null; onUse?: () => void; onOpenRun?: (id: string) => void }) {
  const { gearById, runs } = useStore()
  const zoneOf = useZoneOf()
  if (!suggestion) {
    const rated = runs.filter((r) => r.status === "done").length
    return (
      <p className="text-sm text-muted-foreground">
        {rated < MIN_RUNS
          ? `Log ${MIN_RUNS - rated} more rated run${MIN_RUNS - rated === 1 ? "" : "s"} to get suggestions.`
          : "Add the temperature to get a suggestion."}
      </p>
    )
  }
  if (!suggestion.similar.length) {
    return <p className="text-sm text-muted-foreground">No past runs within 5°C of this. You're in new territory: log this one.</p>
  }
  const names = (ids: string[]) => ids.map((id) => gearById.get(id)?.name ?? "?").join(" + ")
  const label = (v: number | undefined) => RATINGS.find((r) => r.value === v)?.label.toLowerCase()

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {suggestion.groups.map((g) => {
          const group = GROUPS.find((x) => x.id === g.group)!
          return (
            <li key={g.group} className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">{group.label}</span>
              <span className="text-sm font-medium">{g.gear.length ? names(g.gear) : "Nothing"}</span>
              <span className="text-xs text-muted-foreground">
                {g.basis === "just-right" && g.from && `Just right on ${formatDay(g.from.start)}, feels ${g.from.weather.feels}°C`}
                {g.basis === "most-worn" && "No ratings here yet: what you wore most in similar runs"}
              </span>
              {g.cold.length > 0 && (
                <span className="text-xs text-cold">
                  {g.cold.length === 1 ? "Once" : `${g.cold.length} times`} {label(g.cold[0].ratings[g.group])} with {names(g.cold[0].gear.filter((id) => group.zones.includes(zoneOf(id)!))) || "that"}
                </span>
              )}
              {g.warm.length > 0 && (
                <span className="text-xs text-warm">
                  {g.warm.length === 1 ? "Once" : `${g.warm.length} times`} {label(g.warm[0].ratings[g.group])} with {names(g.warm[0].gear.filter((id) => group.zones.includes(zoneOf(id)!))) || "that"}
                </span>
              )}
            </li>
          )
        })}
      </ul>
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer select-none">
          Based on {suggestion.similar.length} similar run{suggestion.similar.length === 1 ? "" : "s"}
        </summary>
        <ul className="mt-2 flex flex-col gap-1">
          {suggestion.similar.map((r) => (
            <li key={r.id}>
              <button className="underline-offset-2 hover:underline" onClick={() => onOpenRun?.(r.id)} type="button">
                {formatDay(r.start)} · {r.name || r.effort} · feels {r.weather.feels}°C
              </button>
            </li>
          ))}
        </ul>
      </details>
      {onUse && (
        <Button type="button" variant="secondary" size="sm" onClick={onUse} className="self-start">
          <Sparkles /> Wear the suggestion
        </Button>
      )}
    </div>
  )
}
