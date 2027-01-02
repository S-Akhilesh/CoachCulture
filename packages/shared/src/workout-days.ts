import {
  type WorkoutDay,
  createWorkoutDay,
  dayFocusOptions,
} from "@formfit/shared/workouts-data"

export const REST_FOCUS = "Rest / Recovery"
export const DEFAULT_FOCUS = "Full Body"

/** What a coach can pick for a training day; anything else can be typed. */
export const trainingFocuses = [
  ...dayFocusOptions.filter((focus) => focus !== REST_FOCUS),
  "Chest",
  "Back",
  "Shoulders",
  "Arms",
]

type Split = { name: string; focuses: (days: number) => string[] }

const BODY_PARTS: Record<number, string[]> = {
  3: ["Chest & Triceps", "Back & Biceps", "Legs & Shoulders"],
  4: ["Chest & Triceps", "Back & Biceps", "Legs", "Shoulders"],
}

/** Ready-made splits. Each repeats when there are more days than it has. */
export const workoutSplits: Split[] = [
  { name: "Full Body", focuses: () => ["Full Body"] },
  { name: "Upper/Lower", focuses: () => ["Upper Body", "Lower Body"] },
  { name: "Push/Pull/Legs", focuses: () => ["Push", "Pull", "Legs"] },
  {
    name: "Body Part",
    focuses: (days) =>
      BODY_PARTS[days] ?? ["Chest", "Back", "Legs", "Shoulders", "Arms"],
  },
]

function splitFocuses(split: Split, days: number) {
  const focuses = split.focuses(days)
  return Array.from({ length: days }, (_, index) => focuses[index % focuses.length])
}

/** The ready-made split these days follow, or null when they're the coach's own. */
export function findSplit(days: WorkoutDay[]): Split | null {
  const current = days.filter((day) => !day.isRestDay).map((day) => day.focus)
  if (current.length === 0) return null
  return (
    workoutSplits.find((split) =>
      splitFocuses(split, current.length).every((focus, i) => focus === current[i])
    ) ?? null
  )
}

/** Gives the training days the split's focuses, in order. Exercises stay. */
export function applySplit(days: WorkoutDay[], split: Split): WorkoutDay[] {
  const focuses = splitFocuses(split, days.filter((day) => !day.isRestDay).length)
  return days.map((day) =>
    day.isRestDay ? day : { ...day, focus: focuses.shift() ?? day.focus }
  )
}

/** A new training day with the first "Day N" name that isn't taken. */
export function nextWorkoutDay(days: WorkoutDay[]): WorkoutDay {
  const names = new Set(days.map((day) => day.name.trim()))
  let number = days.length + 1
  while (names.has(`Day ${number}`)) number += 1
  return createWorkoutDay(number)
}

/**
 * Adds or removes training days to reach `count`, leaving rest days alone.
 * Empty days go first, from the end. `removed` lists days that had exercises,
 * so the coach can be asked before losing them.
 */
export function setTrainingDays(
  days: WorkoutDay[],
  count: number
): { days: WorkoutDay[]; removed: WorkoutDay[] } {
  const split = findSplit(days)
  const training = days.filter((day) => !day.isRestDay)
  const surplus = Math.max(0, training.length - count)
  const fromEnd = [...training].reverse()
  const dropped = [
    ...fromEnd.filter((day) => day.exercises.length === 0),
    ...fromEnd.filter((day) => day.exercises.length > 0),
  ].slice(0, surplus)

  let next = days.filter((day) => !dropped.includes(day))
  for (let i = training.length; i < count; i += 1) next = [...next, nextWorkoutDay(next)]

  // A ready-made split can change with the number of days. Days that already
  // have exercises keep the focus they were built for.
  if (split) {
    const relabelled = applySplit(next, split)
    next = next.map((day, i) => (day.exercises.length > 0 ? day : relabelled[i]))
  }

  return { days: next, removed: dropped.filter((day) => day.exercises.length > 0) }
}
