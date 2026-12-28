import type { CoachStatus } from "@formfit/shared/supabase/auth"

export const COACH_STATUSES: { value: CoachStatus; label: string }[] = [
  { value: "pending", label: "Waiting" },
  { value: "approved", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "rejected", label: "Rejected" },
]

export const PAGE_SIZE = 25

// Pages render on the server, which doesn't know the reader's time zone.
const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", ...options })
  return (iso: string) => formatter.format(new Date(iso))
}

export const formatDay = format({ day: "numeric", month: "short", year: "numeric" })
const formatMinute = format({
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
})
export const formatTime = (iso: string) => `${formatMinute(iso)} IST`

export const countOf = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`
