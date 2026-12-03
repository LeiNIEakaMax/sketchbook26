import { useMemo, useState } from "react"
import { Plus } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { GearSheet } from "@/components/GearSheet"
import { ZONES, type Gear, type Zone } from "@/data/types"
import { useStore } from "@/lib/store"

export function GearList() {
  const { gear, types, runs } = useStore()
  const [editing, setEditing] = useState<Gear | undefined>()
  const [adding, setAdding] = useState<Zone | null>(null)
  const used = useMemo(() => {
    const n = new Map<string, number>()
    for (const r of runs) for (const g of r.gear) n.set(g, (n.get(g) ?? 0) + 1)
    return n
  }, [runs])

  return (
    <div className="flex flex-col gap-6">
      {ZONES.map((z) => {
        const zoneTypes = types.filter((t) => t.zone === z.id).sort((a, b) => a.name.localeCompare(b.name))
        return (
          <section key={z.id} className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">{z.label}</h2>
              <Button variant="ghost" size="sm" onClick={() => setAdding(z.id)}>
                <Plus /> Add gear
              </Button>
            </div>
            <ul className="flex flex-col divide-y rounded-xl border bg-card">
              {zoneTypes.flatMap((t) =>
                gear
                  .filter((g) => g.typeId === t.id)
                  .map((g) => (
                    <li key={g.id}>
                      <button onClick={() => setEditing(g)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-accent/50">
                        <div className="flex min-w-0 flex-1 flex-col">
                          <span className={g.archived ? "text-sm text-muted-foreground line-through" : "text-sm font-medium"}>{g.name}</span>
                          <span className="text-xs text-muted-foreground capitalize">{t.name}</span>
                        </div>
                        {g.archived && <Badge variant="outline">Archived</Badge>}
                        <span className="text-xs text-muted-foreground tabular-nums">{used.get(g.id) ?? 0} runs</span>
                      </button>
                    </li>
                  )),
              )}
              {!zoneTypes.length && <li className="px-4 py-3 text-sm text-muted-foreground">Nothing here yet.</li>}
            </ul>
          </section>
        )
      })}
      <GearSheet open={!!editing} onOpenChange={(o) => !o && setEditing(undefined)} zone="upper" gear={editing} />
      <GearSheet open={adding != null} onOpenChange={(o) => !o && setAdding(null)} zone={adding ?? "upper"} />
    </div>
  )
}
