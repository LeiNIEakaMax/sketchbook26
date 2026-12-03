import { useMemo, useState } from "react"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { ZONES, type Zone } from "@/data/types"
import { GearSheet } from "@/components/GearSheet"
import { useStore } from "@/lib/store"

interface Props {
  value: string[]
  onChange: (ids: string[]) => void
  suggested?: Set<string>
}

export function OutfitPicker({ value, onChange, suggested }: Props) {
  const { gear, runs, typeById } = useStore()
  const [adding, setAdding] = useState<Zone | null>(null)

  const used = useMemo(() => {
    const n = new Map<string, number>()
    for (const r of runs) for (const g of r.gear) n.set(g, (n.get(g) ?? 0) + 1)
    return n
  }, [runs])

  const zoneOf = (id: string) => typeById.get(gear.find((g) => g.id === id)?.typeId ?? "")?.zone

  return (
    <div className="flex flex-col gap-5">
      {ZONES.map((z) => {
        const items = gear
          .filter((g) => typeById.get(g.typeId)?.zone === z.id && (!g.archived || value.includes(g.id)))
          .sort((a, b) => (used.get(b.id) ?? 0) - (used.get(a.id) ?? 0))
        const inZone = value.filter((id) => zoneOf(id) === z.id)
        return (
          <section key={z.id} className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-medium">{z.label}</h3>
              <span className="text-xs text-muted-foreground">{inZone.length ? `${inZone.length} on` : "none"}</span>
            </div>
            <ToggleGroup
              type="multiple"
              variant="outline"
              size="sm"
              spacing={2}
              value={inZone}
              onValueChange={(ids) => onChange([...value.filter((id) => zoneOf(id) !== z.id), ...ids])}
              className="w-full flex-wrap"
            >
              {items.map((g) => (
                <ToggleGroupItem
                  key={g.id}
                  value={g.id}
                  className="relative flex-none data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                >
                  {g.name}
                  {suggested?.has(g.id) && (
                    <span className="absolute -top-1 -right-1 size-2 rounded-full bg-good ring-2 ring-background" aria-label="suggested" />
                  )}
                </ToggleGroupItem>
              ))}
              <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(z.id)} className="text-muted-foreground">
                <Plus /> Add gear
              </Button>
            </ToggleGroup>
          </section>
        )
      })}
      <GearSheet
        open={adding != null}
        onOpenChange={(o) => !o && setAdding(null)}
        zone={adding ?? "upper"}
        onSaved={(g) => onChange([...value, g.id])}
      />
    </div>
  )
}
