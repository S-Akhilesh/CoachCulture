import assert from "node:assert/strict"
import { test } from "node:test"

import { groupPhotosByDay, photoDateProblem } from "@formfit/shared/progress-photos"

test("photos group by day, newest first, with the nearest weight", () => {
  const days = groupPhotosByDay(
    [
      { id: "a", date: "2026-01-05", angle: "front" },
      { id: "b", date: "2026-03-02", angle: "front" },
      { id: "c", date: "2026-01-05", angle: "back" },
      { id: "d", date: "2026-06-01", angle: "side" },
    ],
    [
      { date: "2026-01-01", weight: 80 },
      { date: "2026-01-04", weight: 79 },
      { date: "2026-03-09", weight: 75 },
    ]
  )
  assert.deepEqual(
    days.map(({ date, weight }) => [date, weight]),
    // Nothing was logged within a week of June 1.
    [["2026-06-01", null], ["2026-03-02", 75], ["2026-01-05", 79]]
  )
  assert.deepEqual(days[2].photos, {
    front: "/api/progress-photos/a",
    back: "/api/progress-photos/c",
  })
})

test("a photo's date must be real and not in the future", () => {
  assert.equal(photoDateProblem("2026-01-05", "2026-01-05"), null)
  for (const date of ["2026-01-06", "2026-13-01", "", null, "2026-01-05T00:00"]) {
    assert.ok(photoDateProblem(date, "2026-01-05"), String(date))
  }
})
