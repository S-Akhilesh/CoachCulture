import type { CoachStatus } from "@formfit/shared/supabase/auth"

export const COACH_TABS: {
  value: string
  label: string
  status: CoachStatus
  /** Only those who have, or haven't, ever signed in. */
  signedIn?: boolean
}[] = [
  { value: "pending", label: "Waiting", status: "pending", signedIn: true },
  { value: "approved", label: "Active", status: "approved" },
  { value: "suspended", label: "Suspended", status: "suspended" },
  { value: "rejected", label: "Rejected", status: "rejected" },
  { value: "unfinished", label: "Not finished", status: "pending", signedIn: false },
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
