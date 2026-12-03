import { useState } from "react"
import { ArrowLeft, History as HistoryIcon, PencilLine, RotateCcw, Shirt, Sun } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { Run } from "@/data/types"
import { useStore } from "@/lib/store"
import { nowLocal, uid } from "@/lib/time"
import { cn } from "@/lib/utils"
import { GearList } from "@/screens/GearList"
import { History } from "@/screens/History"
import { RunEditor } from "@/screens/RunEditor"
import { Today } from "@/screens/Today"

type Tab = "today" | "log" | "history" | "gear"
const TABS: { id: Tab; label: string; icon: typeof Sun }[] = [
  { id: "today", label: "Today", icon: Sun },
  { id: "log", label: "Log", icon: PencilLine },
  { id: "history", label: "History", icon: HistoryIcon },
  { id: "gear", label: "Gear", icon: Shirt },
]

export default function App() {
  const store = useStore()
  const [tab, setTab] = useState<Tab>("today")
  const [editing, setEditing] = useState<{ run: Run; isNew: boolean } | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)

  const newRun = (): Run => {
    const start = nowLocal()
    const hour = Number(start.slice(11, 13))
    return {
      id: uid("r"),
      name: "",
      start,
      effort: "easy",
      place: store.place ?? undefined,
      weather: { temp: null, feels: null, conditions: [], isDay: hour >= 7 && hour < 17, edited: [] },
      gear: [],
      ratings: {},
      note: "",
      status: "in-progress",
    }
  }

  const go = (t: Tab) => {
    setTab(t)
    if (t === "log" && !editing) setEditing({ run: newRun(), isNew: true })
    window.scrollTo({ top: 0 })
  }
  const startRun = () => {
    setEditing({ run: newRun(), isNew: true })
    setTab("log")
    window.scrollTo({ top: 0 })
  }
  const openRun = (id: string) => {
    const run = store.runs.find((r) => r.id === id)
    if (!run) return
    setEditing({ run, isNew: false })
    setTab("log")
    window.scrollTo({ top: 0 })
  }
  const doneEditing = () => {
    setEditing(null)
    setTab("history")
    window.scrollTo({ top: 0 })
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col">
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b bg-background/95 px-2 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur">
        <Button variant="ghost" size="icon" asChild>
          <a href="../../" aria-label="Back to sketchbook26" title="Back to sketchbook26">
            <ArrowLeft />
          </a>
        </Button>
        <h1 className="flex-1 truncate text-base font-semibold">Layering guide</h1>
        {confirmReset ? (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => setConfirmReset(false)}>
              Keep edits
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                store.reset()
                setEditing(null)
                setConfirmReset(false)
                setTab("today")
              }}
            >
              Reset demo
            </Button>
          </div>
        ) : (
          <>
            <Badge variant="secondary" title="Changes are kept until you reload. Saving comes later.">
              Demo · not saved
            </Badge>
            <Button variant="ghost" size="icon" onClick={() => setConfirmReset(true)} aria-label="Reset demo data" title="Reset demo data">
              <RotateCcw />
            </Button>
          </>
        )}
      </header>

      <main className="flex-1 px-4 pt-4 pb-28">
        {tab === "today" && <Today onStart={startRun} onOpenRun={openRun} />}
        {tab === "log" && editing && (
          <RunEditor key={editing.run.id} run={editing.run} isNew={editing.isNew} onDone={doneEditing} onOpenRun={openRun} />
        )}
        {tab === "history" && <History onOpenRun={openRun} onStart={startRun} />}
        {tab === "gear" && <GearList />}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <ul className="mx-auto grid max-w-lg grid-cols-4">
          {TABS.map(({ id, label, icon: Icon }) => (
            <li key={id}>
              <button
                onClick={() => go(id)}
                aria-current={tab === id ? "page" : undefined}
                className={cn(
                  "flex w-full flex-col items-center gap-0.5 py-2.5 text-[11px] transition-colors",
                  tab === id ? "text-foreground" : "text-muted-foreground",
                )}
              >
                <Icon className="size-5" strokeWidth={tab === id ? 2.25 : 1.75} />
                {label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
