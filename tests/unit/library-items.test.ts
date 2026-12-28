import assert from "node:assert/strict"
import { test } from "node:test"

import {
  type FoodInput,
  describeMicronutrients,
  parseExerciseInput,
  parseFoodInput,
  readMicronutrients,
} from "@formfit/shared/library-items"

const food: FoodInput = {
  name: "Ragi dosa",
  servingAmount: 100,
  servingUnit: "g",
  calories: 133,
  protein: 3.5,
  carbs: 24,
  fat: 2,
  micronutrients: {},
}

const problem = (input: Partial<FoodInput>) => {
  const result = parseFoodInput({ ...food, ...input })
  return result.ok ? null : result.error
}

test("a custom exercise reuses a known category and allows new ones", () => {
  const parse = (category: string) =>
    parseExerciseInput({ name: "  Sled   push ", category, equipment: "" })
  assert.deepEqual(parse("chest"), {
    ok: true,
    value: { name: "Sled push", category: "Chest", equipment: "None" },
  })
  assert.equal(parse("Conditioning").ok, true)
  assert.equal(parse(" ").ok, false)
  assert.equal(parseExerciseInput({ name: "", category: "Core", equipment: "" }).ok, false)
})

test("custom food values are checked", () => {
  assert.equal(problem({}), null)
  assert.match(problem({ name: " " })!, /name/)
  assert.match(problem({ servingAmount: 0 })!, /serving size/)
  assert.match(problem({ calories: NaN })!, /calories/)
  assert.match(problem({ protein: -1 })!, /protein/)
  assert.match(problem({ micronutrients: { iron: -2 } })!, /Iron/)
})

test("unknown micronutrients stay unknown instead of becoming zero", () => {
  const result = parseFoodInput({
    ...food,
    micronutrients: { iron: 3.9, zinc: 0, made_up: 5 } as FoodInput["micronutrients"],
  })
  assert.deepEqual(result.ok && result.value.micronutrients, { iron: 3.9, zinc: 0 })
  assert.deepEqual(readMicronutrients({ iron: "lots", fiber: 4, other: 1 }), { fiber: 4 })
  assert.deepEqual(readMicronutrients(null), {})
})

test("micronutrients scale with the servings", () => {
  assert.equal(describeMicronutrients({ iron: 3.9, fiber: 4 }, 1.5), "Fiber 6 g · Iron 5.85 mg")
  assert.equal(describeMicronutrients({}), "")
})
