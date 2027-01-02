import assert from "node:assert/strict"
import { test } from "node:test"

import {
  applySplit,
  findSplit,
  setTrainingDays,
  workoutSplits,
} from "@formfit/shared/workout-days"
import {
  type WorkoutDay,
  createEmptyDraft,
  createExerciseFromLibrary,
} from "@formfit/shared/workouts-data"

const split = (name: string) => workoutSplits.find((item) => item.name === name)!
const focuses = (days: WorkoutDay[]) => days.map((day) => day.focus)
const names = (days: WorkoutDay[]) => days.map((day) => day.name)
const start = () => createEmptyDraft().days
const exercise = createExerciseFromLibrary({
  id: "1",
  name: "Squat",
  muscleGroup: "Quads",
  equipment: "Barbell",
})
const fill = (days: WorkoutDay[], index: number) =>
  days.map((day, i) => (i === index ? { ...day, exercises: [exercise] } : day))

test("a new plan has as many training days as it says", () => {
  const draft = createEmptyDraft()
  assert.equal(draft.days.filter((day) => !day.isRestDay).length, draft.daysPerWeek)
})

test("the number of days entered is the number of days made", () => {
  for (const count of [1, 2, 3, 4, 5, 6, 7]) {
    const { days, removed } = setTrainingDays(start(), count)
    assert.equal(days.length, count)
    assert.deepEqual(removed, [])
    assert.equal(new Set(names(days)).size, count)
  }
})

test("empty days go first, and days with exercises are reported", () => {
  const days = fill(start(), 2)
  const two = setTrainingDays(days, 2)
  assert.deepEqual(names(two.days), ["Day 1", "Day 3"])
  assert.deepEqual(two.removed, [])

  const one = setTrainingDays(fill(days, 0), 1)
  assert.deepEqual(names(one.days), ["Day 1"])
  assert.deepEqual(names(one.removed), ["Day 3"])
})

test("rest days aren't counted or removed", () => {
  const days = start().map((day, i) => (i === 1 ? { ...day, isRestDay: true } : day))
  assert.deepEqual(names(setTrainingDays(days, 1).days), ["Day 1", "Day 2"])
  assert.equal(setTrainingDays(days, 3).days.length, 4)
  assert.equal(applySplit(days, split("Push/Pull/Legs"))[1].focus, days[1].focus)
})

test("a split repeats over the days and follows the number of days", () => {
  const ppl = applySplit(start(), split("Push/Pull/Legs"))
  assert.deepEqual(focuses(ppl), ["Push", "Pull", "Legs"])
  assert.equal(findSplit(ppl)?.name, "Push/Pull/Legs")
  assert.deepEqual(focuses(setTrainingDays(ppl, 5).days), ["Push", "Pull", "Legs", "Push", "Pull"])

  const parts = applySplit(start(), split("Body Part"))
  assert.equal(parts[0].focus, "Chest & Triceps")
  assert.deepEqual(focuses(setTrainingDays(parts, 5).days), [
    "Chest", "Back", "Legs", "Shoulders", "Arms",
  ])
  // A day that's already built keeps its focus.
  assert.equal(setTrainingDays(fill(parts, 0), 5).days[0].focus, "Chest & Triceps")
})

test("the coach's own focuses are kept when days are added", () => {
  const own = start().map((day, i) => ({ ...day, focus: `Mine ${i}` }))
  assert.equal(findSplit(own), null)
  assert.deepEqual(focuses(setTrainingDays(own, 4).days), ["Mine 0", "Mine 1", "Mine 2", "Full Body"])
})
