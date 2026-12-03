import { GROUPS, RATINGS, type Run } from "@/data/types"
import { cn } from "@/lib/utils"

export function ratingColor(v: number | undefined) {
  if (v == null) return "bg-muted border border-border"
  if (v <= 1) return "bg-cold"
  if (v === 2) return "bg-cold/50"
  if (v === 3) return "bg-good"
  if (v === 4) return "bg-warm/50"
  return "bg-warm"
}

export function RatingDots({ run }: { run: Run }) {
  return (
    <div className="flex gap-1.5">
      {GROUPS.map((g) => {
        const v = run.ratings[g.id]
        const label = `${g.label}: ${RATINGS.find((r) => r.value === v)?.label ?? "not rated"}`
        return <span key={g.id} title={label} aria-label={label} className={cn("size-2.5 rounded-full", ratingColor(v))} />
      })}
    </div>
  )
}
