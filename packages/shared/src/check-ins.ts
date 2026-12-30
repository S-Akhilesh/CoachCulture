/** Weekly check-ins, for both apps. check-ins-store.ts reads and writes them. */

export const CHECK_IN_QUESTIONS = [
  { key: "training", label: "Training", question: "How did your workouts go?" },
  { key: "food", label: "Food", question: "How well did you stick to your diet plan?" },
  { key: "sleep", label: "Sleep", question: "How well did you sleep?" },
  { key: "energy", label: "Energy", question: "How was your energy?" },
] as const

export type CheckInKey = (typeof CHECK_IN_QUESTIONS)[number]["key"]
export type CheckInRatings = Record<CheckInKey, number>

/** What 1 to 5 mean. */
export const RATINGS = ["Very poor", "Poor", "Okay", "Good", "Great"] as const

export const MAX_CHECK_IN_NOTES = 2000

export type CheckIn = {
  /** The Sunday it is for, as YYYY-MM-DD. */
  week: string
  ratings: CheckInRatings
  notes: string
  weight: number | null
  at: string
  seen: boolean
}

export type CheckInAnswers = Pick<CheckIn, "week" | "ratings" | "notes" | "weight">

/** One of a coach's clients this week. */
export type ClientCheckIn = {
  clientId: string
  name: string
  week: string
  checkIn: CheckIn | null
}

/** "Sun, 3 Jan". The same everywhere: a week isn't a moment in someone's time zone. */
export function weekLabel(week: string) {
  return new Date(`${week}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })
}

/** What's wrong with someone's answers, or null. */
export function checkInProblem({ week, ratings, notes, weight }: CheckInAnswers): string | null {
  if (typeof week !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(week)) return "That week isn't valid."
  const missing = CHECK_IN_QUESTIONS.filter(({ key }) => {
    const rating = ratings?.[key]
    return !Number.isInteger(rating) || rating < 1 || rating > 5
  })
  if (missing.length > 0) {
    return `Choose an answer for ${missing.map(({ label }) => label.toLowerCase()).join(", ")}.`
  }
  if (typeof notes !== "string" || notes.length > MAX_CHECK_IN_NOTES) {
    return `Notes can be up to ${MAX_CHECK_IN_NOTES} characters.`
  }
  if (weight !== null && !(typeof weight === "number" && weight > 0 && weight <= 500)) {
    return "Enter a weight between 0 and 500 kg, or leave it empty."
  }
  return null
}
