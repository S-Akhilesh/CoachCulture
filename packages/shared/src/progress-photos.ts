/** A client's progress photos: dated front, side and back pictures. */

import { formatDisplayDate } from "@formfit/shared/clients-data"

export const PHOTO_ANGLES = ["front", "side", "back"] as const
export type PhotoAngle = (typeof PHOTO_ANGLES)[number]

export type ProgressPhoto = { id: string; date: string; angle: PhotoAngle }

/** One day's photos by angle, as addresses, with the weight logged on or near that day. */
export type PhotoDay = {
  date: string
  label: string
  photos: Partial<Record<PhotoAngle, string>>
  weight: number | null
}

/** Each app serves this itself, and only to someone allowed to see the photo. */
export const progressPhotoUrl = (id: string) => `/api/progress-photos/${id}`

const DAY_MS = 24 * 60 * 60 * 1000
/** A weigh-in further away than this says little about the photo. */
const NEAR_DAYS = 7

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS)

/** Newest day first. */
export function groupPhotosByDay(
  photos: ProgressPhoto[],
  entries: { date: string; weight: number }[]
): PhotoDay[] {
  const days = new Map<string, PhotoDay>()
  for (const { id, date, angle } of photos) {
    const day = days.get(date) ?? {
      date,
      label: formatDisplayDate(date),
      photos: {},
      weight: nearestWeight(date, entries),
    }
    day.photos[angle] = progressPhotoUrl(id)
    days.set(date, day)
  }
  return [...days.values()].sort((a, b) => b.date.localeCompare(a.date))
}

function nearestWeight(date: string, entries: { date: string; weight: number }[]) {
  let best: { away: number; weight: number } | null = null
  for (const entry of entries) {
    const away = Math.abs(daysBetween(entry.date, date))
    if (away <= NEAR_DAYS && (!best || away < best.away)) best = { away, weight: entry.weight }
  }
  return best?.weight ?? null
}

/** What's wrong with a photo's date, or null. `lastDay` is the latest allowed. */
export function photoDateProblem(date: unknown, lastDay: string): string | null {
  if (
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(Date.parse(date)) ||
    date < "1900-01-01"
  ) {
    return "Enter a valid date."
  }
  return date > lastDay ? "The date can't be in the future." : null
}
