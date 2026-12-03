const pad = (n: number) => String(n).padStart(2, "0")

/** Now as a local YYYY-MM-DDTHH:mm string. */
export function nowLocal() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function formatDay(start: string) {
  const d = new Date(start)
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" })
}

export function formatTime(start: string) {
  return new Date(start).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
}

export function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`
}
