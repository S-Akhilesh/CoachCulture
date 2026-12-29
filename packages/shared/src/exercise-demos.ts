/** How an exercise is done: the coach's YouTube video and written steps. */

export type ExerciseVideo = { id: string; start: number }
export type ExerciseDemo = { video: ExerciseVideo | null; instructions: string }

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/
const HOSTS = ["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com"]
const DAY_SECONDS = 24 * 60 * 60

/** "90", "90s" or "1m30s" from a link's start time. */
function parseStart(value: string | null): number {
  const parts = value?.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/)
  if (!parts) return 0
  const [hours, minutes, seconds] = parts.slice(1).map((part) => Number(part ?? 0))
  const start = hours * 3600 + minutes * 60 + seconds
  return start <= DAY_SECONDS ? start : 0
}

/** Reads a pasted YouTube link of any kind; null when it isn't one video. */
export function parseYouTubeLink(text: unknown): ExerciseVideo | null {
  if (typeof text !== "string" || !text.trim()) return null
  let url: URL
  try {
    const link = text.trim()
    url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`)
  } catch {
    return null
  }

  const host = url.hostname.replace(/^www\./, "")
  const [first, second] = url.pathname.split("/").filter(Boolean)
  let id: string | null | undefined = null
  if (host === "youtu.be") id = first
  else if (HOSTS.includes(host)) {
    if (first === "watch") id = url.searchParams.get("v")
    else if (["shorts", "embed", "live"].includes(first)) id = second
  }
  if (!id || !VIDEO_ID.test(id)) return null
  return { id, start: parseStart(url.searchParams.get("t") ?? url.searchParams.get("start")) }
}

export const youTubeLink = ({ id, start }: ExerciseVideo) =>
  `https://youtu.be/${id}${start ? `?t=${start}` : ""}`

/** The player's address. This host sets no tracking cookies until it's played. */
export const youTubeEmbed = ({ id, start }: ExerciseVideo) =>
  `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1${start ? `&start=${start}` : ""}`

export const youTubeSearch = (exercise: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(`how to do ${exercise}`)}`

type VideoRow = { coach_id: string; youtube_id: string; start_seconds: number }

/** One coach's video out of an exercise's rows. */
export function pickVideo(rows: VideoRow[] | undefined, coachId: string): ExerciseVideo | null {
  const row = rows?.find((item) => item.coach_id === coachId)
  return row ? { id: row.youtube_id, start: row.start_seconds } : null
}
