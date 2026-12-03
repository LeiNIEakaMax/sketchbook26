import type { Zone } from "@/data/types"
import { cn } from "@/lib/utils"

// Placeholder runner: a plain front-view silhouette. Each zone darkens with
// the number of layers on it. Real figure artwork comes later.
const SHAPES: Record<Zone, string> = {
  head: "M76 44a24 24 0 0 1 48 0v6H76z",
  neck: "M86 72h28v14H86z",
  upper:
    "M66 88q34-10 68 0l20 10 10 106-16 2-10-84-4 82H68l-4-82-10 84-16-2 10-106z",
  legs: "M68 200h64l-4 168h-22l-6-120-6 120H72z",
  hands: "M38 210a11 11 0 1 0 22 0 11 11 0 1 0-22 0M140 210a11 11 0 1 0 22 0 11 11 0 1 0-22 0",
}

const BODY = [
  "M100 20a26 26 0 1 1 0 52 26 26 0 1 1 0-52z",
  "M88 68h24v20H88z",
  "M66 88q34-10 68 0l20 10 10 106-16 2-10-84-4 82H68l-4-82-10 84-16-2 10-106z",
  "M68 200h64l-4 168h-22l-6-120-6 120H72z",
  "M38 210a11 11 0 1 0 22 0 11 11 0 1 0-22 0M140 210a11 11 0 1 0 22 0 11 11 0 1 0-22 0",
  "M70 368h36v12H64q0-8 6-12zM94 368h36q6 4 6 12H94z",
]

export function Silhouette({ layers, className }: { layers: Partial<Record<Zone, number>>; className?: string }) {
  return (
    <svg viewBox="30 14 140 372" className={cn("h-full w-auto", className)} role="img" aria-label="Runner figure showing the chosen layers">
      <g className="fill-muted stroke-border" strokeWidth={1}>
        {BODY.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      {(Object.keys(SHAPES) as Zone[]).map((z) => {
        const n = layers[z] ?? 0
        if (!n) return null
        return (
          <path
            key={z}
            d={SHAPES[z]}
            className="fill-foreground transition-opacity duration-200"
            style={{ opacity: Math.min(0.2 + n * 0.2, 0.85) }}
          />
        )
      })}
    </svg>
  )
}

export function layersFor(ids: string[], zoneOfGear: (id: string) => Zone | undefined) {
  const out: Partial<Record<Zone, number>> = {}
  for (const id of ids) {
    const z = zoneOfGear(id)
    if (z) out[z] = (out[z] ?? 0) + 1
  }
  return out
}
