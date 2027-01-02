import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { LIBRARY_LIMITS, MICRONUTRIENTS, readMicronutrients } from "@formfit/shared/library-items"

import { buildExisting, buildFoods, buildSql, workOut } from "../../supabase/food-library/build.ts"

const migration = (name: string) =>
  readFileSync(new URL(`../../supabase/migrations/${name}.sql`, import.meta.url), "utf8")

const foods = buildFoods()
const firstFoods = new Map(
  [
    ...migration("20261202120000_global_exercise_food_library").matchAll(
      /\(NULL, '((?:[^']|'')+)', [\d.]+, '[^']+', ([\d.]+), [\d.]+, [\d.]+, [\d.]+\)/g
    ),
  ].map((match) => [match[1], Number(match[2])])
)

test("the migration is what the recipes make", () => {
  assert.equal(migration("20270110120000_indian_foods"), buildSql())
})

test("every food has a new name and believable numbers", () => {
  const names = new Set([...firstFoods.keys()].map((name) => name.toLowerCase()))
  for (const food of foods) {
    assert.ok(!names.has(food.name.toLowerCase()), `${food.name} is already there`)
    names.add(food.name.toLowerCase())
    assert.ok(food.name.length <= LIBRARY_LIMITS.name && food.calories > 0)

    // Calories should follow from the macros (4, 4 and 9 a gram).
    const fromMacros = food.protein * 4 + food.carbs * 4 + food.fat * 9
    assert.ok(
      Math.abs(fromMacros - food.calories) <= Math.max(12, food.calories * 0.15),
      `${food.name}: ${food.calories} kcal, ${Math.round(fromMacros)} from macros`
    )
  }
})

test("vitamins and minerals use the library's names and units", () => {
  const keys = new Set<string>(MICRONUTRIENTS.map((item) => item.key))
  for (const { name, micronutrients } of [...foods, ...buildExisting()]) {
    assert.ok(Object.keys(micronutrients).length >= 9, name)
    assert.ok(Object.keys(micronutrients).every((key) => keys.has(key)), name)
    assert.deepEqual(readMicronutrients(micronutrients), micronutrients)
  }
})

test("foods already in the library match their listed calories", () => {
  for (const food of buildExisting()) {
    const listed = firstFoods.get(food.name)
    assert.ok(listed, `${food.name} isn't in the library`)
    assert.ok(
      Math.abs(food.calories - listed) <= Math.max(12, listed * 0.2),
      `${food.name}: listed ${listed}, worked out ${food.calories}`
    )
  }
})

test("an amount USDA didn't measure is left out, and plants have no B12", () => {
  assert.equal(workOut({ toor: 100 }).micronutrients.sugar, undefined)
  assert.equal(workOut({ atta: 100 }).micronutrients.vitaminB12, 0)
  assert.ok(workOut({ milk: 100 }, true).micronutrients.calcium! > 100)
})
