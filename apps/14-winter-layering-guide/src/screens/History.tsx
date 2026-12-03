import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { RatingDots } from "@/components/RatingDots"
import { GROUPS } from "@/data/types"
import { useStore } from "@/lib/store"
import { formatDay } from "@/lib/time"

export function History({ onOpenRun, onStart }: { onOpenRun: (id: string) => void; onStart: () => void }) {
  const { runs } = useStore()
  if (!runs.length) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <p className="font-medium">No runs yet</p>
        <p className="text-sm text-muted-foreground">Log what you wear before a run, then rate how it felt after.</p>
        <Button onClick={onStart}>Log a run</Button>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{runs.length} runs</span>
        <span className="flex items-center gap-1.5">
          Dots: {GROUPS.map((g) => g.label).join(", ")}
        </span>
      </div>
      <ul className="flex flex-col divide-y rounded-xl border bg-card">
        {runs.map((r) => (
          <li key={r.id}>
            <button onClick={() => onOpenRun(r.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-accent/50">
              <div className="w-14 shrink-0 text-right">
                <div className="text-lg font-semibold tabular-nums">{r.weather.feels ?? "–"}°</div>
                <div className="text-[11px] text-muted-foreground">feels</div>
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium">{r.name || "Run"}</span>
                  {r.status === "in-progress" && <Badge>Rate it</Badge>}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {formatDay(r.start)} · <span className="capitalize">{r.effort}</span> · {r.weather.temp}°C{" "}
                  {r.weather.conditions.join(", ")}
                </div>
              </div>
              <RatingDots run={r} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
