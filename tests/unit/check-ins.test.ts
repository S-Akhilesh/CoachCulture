import assert from "node:assert/strict"
import { test } from "node:test"

import { type CheckInAnswers, checkInProblem, weekLabel } from "../../packages/shared/src/check-ins.ts"

const good: CheckInAnswers = {
  week: "2027-01-03",
  ratings: { training: 5, food: 1, sleep: 3, energy: 4 },
  notes: "",
  weight: null,
}

test("a check-in needs every answer, on the scale", () => {
  assert.equal(checkInProblem(good), null)
  assert.equal(checkInProblem({ ...good, weight: 72.5 }), null)
  const { training, food } = good.ratings
  assert.equal(
    checkInProblem({ ...good, ratings: { training, food } as CheckInAnswers["ratings"] }),
    "Choose an answer for sleep, energy."
  )
  assert.ok(checkInProblem({ ...good, ratings: { ...good.ratings, food: 6 } }))
  assert.ok(checkInProblem({ ...good, ratings: { ...good.ratings, food: 2.5 } }))
  assert.ok(checkInProblem({ ...good, weight: 0 }))
  assert.ok(checkInProblem({ ...good, weight: Number.NaN }))
  assert.ok(checkInProblem({ ...good, notes: "a".repeat(2001) }))
  assert.ok(checkInProblem({ ...good, week: "soon" }))
})

test("a week is named the same in every time zone", () => {
  assert.match(weekLabel("2027-01-03"), /Sun.*3.*Jan/)
})
