import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { ZONES, type Gear, type Zone } from "@/data/types"
import { useStore } from "@/lib/store"
import { uid } from "@/lib/time"

const NEW = "__new__"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Zone to start in when adding. */
  zone: Zone
  /** Edit this item instead of adding one. */
  gear?: Gear
  onSaved?: (g: Gear) => void
}

export function GearSheet({ open, onOpenChange, zone: startZone, gear, onSaved }: Props) {
  const { types, typeById, addType, saveGear } = useStore()
  const [name, setName] = useState("")
  const [zone, setZone] = useState<Zone>(startZone)
  const [typeId, setTypeId] = useState("")
  const [newType, setNewType] = useState("")
  const [tried, setTried] = useState(false)

  useEffect(() => {
    if (!open) return
    const t = gear ? typeById.get(gear.typeId) : undefined
    const z = t?.zone ?? startZone
    const zoneTypes = types.filter((x) => x.zone === z)
    setName(gear?.name ?? "")
    setZone(z)
    setTypeId(t?.id ?? (zoneTypes.length ? zoneTypes[0].id : NEW))
    setNewType("")
    setTried(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const zoneTypes = types.filter((t) => t.zone === zone)
  const nameError = !name.trim() ? "Give it a name, like “Salomon jacket”." : ""
  const typeError = typeId === NEW && !newType.trim() ? "Name the new type, like “thin jacket”." : ""

  const changeZone = (z: Zone) => {
    setZone(z)
    const first = types.find((t) => t.zone === z)
    setTypeId(first ? first.id : NEW)
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (nameError || typeError) return
    let tid = typeId
    if (typeId === NEW) {
      const existing = zoneTypes.find((t) => t.name.toLowerCase() === newType.trim().toLowerCase())
      if (existing) tid = existing.id
      else {
        tid = uid("t")
        addType({ id: tid, name: newType.trim().toLowerCase(), zone })
      }
    }
    const saved: Gear = { ...gear, id: gear?.id ?? uid("g"), name: name.trim(), typeId: tid }
    saveGear(saved)
    onSaved?.(saved)
    onOpenChange(false)
  }

  const toggleArchive = () => {
    if (!gear) return
    saveGear({ ...gear, archived: !gear.archived })
    onOpenChange(false)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[90dvh] rounded-t-xl">
        <form onSubmit={submit} className="flex flex-col overflow-y-auto" noValidate>
          <SheetHeader>
            <SheetTitle>{gear ? "Edit gear" : "Add gear"}</SheetTitle>
            <SheetDescription>Name the item and say what type of garment it is.</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="gear-name">Name</Label>
              <Input
                id="gear-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={tried && !!nameError}
                autoComplete="off"
              />
              {tried && nameError && <p className="text-sm text-destructive">{nameError}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label>Body zone</Label>
                <Select value={zone} onValueChange={(v) => changeZone(v as Zone)}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ZONES.map((z) => (
                      <SelectItem key={z.id} value={z.id}>
                        {z.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Type</Label>
                <Select value={typeId} onValueChange={setTypeId}>
                  <SelectTrigger className="w-full capitalize">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {zoneTypes.map((t) => (
                      <SelectItem key={t.id} value={t.id} className="capitalize">
                        {t.name}
                      </SelectItem>
                    ))}
                    <SelectItem value={NEW}>New type…</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {typeId === NEW && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="gear-type">New type</Label>
                <Input
                  id="gear-type"
                  value={newType}
                  onChange={(e) => setNewType(e.target.value)}
                  aria-invalid={tried && !!typeError}
                  autoComplete="off"
                />
                {tried && typeError && <p className="text-sm text-destructive">{typeError}</p>}
              </div>
            )}
          </div>
          <SheetFooter className="pb-6">
            <Button type="submit">{gear ? "Save gear" : "Add gear"}</Button>
            {gear && (
              <Button type="button" variant="ghost" onClick={toggleArchive}>
                {gear.archived ? "Bring back to the list" : "Archive (hide from pickers)"}
              </Button>
            )}
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}
