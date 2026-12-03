import { useState } from "react"
import { LocateFixed, MapPin, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import type { Place } from "@/data/types"
import { currentPosition, searchPlaces } from "@/lib/weather"

export function PlacePicker({ place, onChange }: { place: Place | null | undefined; onChange: (p: Place) => void }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<Place[]>([])
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  const pick = (p: Place) => {
    onChange(p)
    setOpen(false)
    setResults([])
    setQuery("")
    setError("")
  }

  const locate = async () => {
    setBusy(true)
    setError("")
    try {
      pick(await currentPosition())
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const search = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!query.trim()) return
    setBusy(true)
    setError("")
    try {
      const found = await searchPlaces(query.trim())
      setResults(found)
      if (!found.length) setError(`No place called "${query.trim()}". Try a nearby city.`)
    } catch {
      setError("Place search didn't answer. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} className="max-w-full">
        <MapPin />
        <span className="truncate">{place?.name ?? "Set location"}</span>
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] rounded-t-xl">
          <SheetHeader>
            <SheetTitle>Location</SheetTitle>
            <SheetDescription>Weather is looked up for this place.</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-3 overflow-y-auto px-4 pb-6">
            <Button variant="secondary" onClick={locate} disabled={busy}>
              <LocateFixed /> Use my location
            </Button>
            <form onSubmit={search} className="flex gap-2">
              <Input
                aria-label="Search a place"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. Toronto"
                enterKeyHint="search"
              />
              <Button type="submit" variant="outline" disabled={busy}>
                <Search /> Search
              </Button>
            </form>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <ul className="flex flex-col">
              {results.map((r) => (
                <li key={`${r.lat},${r.lon}`}>
                  <button className="w-full rounded-md px-3 py-3 text-left text-sm hover:bg-accent" onClick={() => pick(r)}>
                    {r.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
