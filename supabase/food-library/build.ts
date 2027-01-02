/**
 * Works out the shared foods from their ingredients and prints the SQL.
 *   node supabase/food-library/build.ts sql > supabase/migrations/<name>.sql
 *   node supabase/food-library/build.ts table
 * Ingredient values are USDA FoodData Central's, per 100 g (public domain, CC0).
 */
import { readFileSync } from "node:fs"

import { type Grams, existingFoods, newFoods } from "./recipes.ts"

const MICROS = [
  "fiber", "sugar", "saturatedFat", "cholesterol", "sodium", "potassium", "calcium",
  "iron", "magnesium", "zinc", "vitaminA", "vitaminC", "vitaminD", "vitaminB12",
] as const
type Micro = (typeof MICROS)[number]
type Ingredient = { source: string; fdcId: number; kcal: number; protein: number; carbs: number; fat: number } & Partial<Record<Micro, number>>

const ingredients: Record<string, Ingredient> = JSON.parse(
  readFileSync(new URL("./ingredients.json", import.meta.url), "utf8")
)

/** Roughly what's left after cooking; minerals stay in the dish. */
const KEPT: Partial<Record<Micro, number>> = { vitaminC: 0.6, vitaminB12: 0.85, vitaminA: 0.9 }

/** Not measured by USDA, but known to be none. */
const ANIMAL = new Set(["goat", "prawn"])
const isNone = (ingredient: string, key: Micro) =>
  ANIMAL.has(ingredient)
    ? key === "fiber" || key === "sugar"
    : key === "cholesterol" || key === "vitaminB12"

const round = (value: number, digits = 1) => Number(value.toFixed(digits))
const neat = (value: number) => round(value, value < 10 ? 1 : 0)

export function workOut(grams: Grams, raw = false) {
  const parts = Object.entries(grams).map(([key, amount]) => {
    if (!ingredients[key]) throw new Error(`Unknown ingredient: ${key}`)
    return { key, item: ingredients[key], amount }
  })
  const weight = parts.reduce((sum, part) => sum + part.amount, 0)
  const total = (key: "kcal" | "protein" | "carbs" | "fat" | Micro) =>
    parts.reduce((sum, { item, amount }) => sum + ((item[key] ?? 0) * amount) / 100, 0)

  const micronutrients: Partial<Record<Micro, number>> = {}
  for (const key of MICROS) {
    // Unknown for a real share of the dish means unknown for the dish.
    const unknown = parts.reduce(
      (sum, part) =>
        sum + (part.item[key] === undefined && !isNone(part.key, key) ? part.amount : 0),
      0
    )
    if (unknown > weight * 0.1) continue
    micronutrients[key] = neat(total(key) * (raw ? 1 : (KEPT[key] ?? 1)))
  }
  return {
    calories: Math.round(total("kcal")),
    protein: round(total("protein")),
    carbs: round(total("carbs")),
    fat: round(total("fat")),
    micronutrients,
  }
}

export const buildFoods = () =>
  newFoods.map(([name, size, unit, grams, raw]) => ({
    name, size, unit, ...workOut(grams, raw === "raw"),
  }))
export const buildExisting = () =>
  existingFoods.map(([name, grams, raw]) => ({ name, ...workOut(grams, raw === "raw") }))

const quote = (value: string) => `'${value.replaceAll("'", "''")}'`

export function buildSql() {
  const foods = buildFoods().map(
    (food) =>
      `  (NULL, ${quote(food.name)}, ${food.size}, ${quote(food.unit)}, ${food.calories}, ${food.protein}, ${food.carbs}, ${food.fat}, ${quote(JSON.stringify(food.micronutrients))})`
  )
  const existing = buildExisting().map(
    (food) => `  (${quote(food.name)}, ${quote(JSON.stringify(food.micronutrients))})`
  )
  return `-- More Indian foods for everyone, with vitamins and minerals, and the same for
-- foods that were already there. Made by supabase/food-library/build.ts: change
-- the recipes there, not here. Values are estimates for typical home cooking,
-- worked out from USDA FoodData Central (public domain).

INSERT INTO public.foods
  (owner_coach_id, name, serving_size, serving_unit, calories, protein, carbohydrates, fat, micronutrients)
VALUES
${foods.join(",\n")}
ON CONFLICT (lower(name)) WHERE owner_coach_id IS NULL DO NOTHING;

-- Calories and macros stay as they are: saved plans use them.
UPDATE public.foods AS food
SET micronutrients = known.micronutrients::jsonb
FROM (VALUES
${existing.join(",\n")}
) AS known (name, micronutrients)
WHERE food.owner_coach_id IS NULL
  AND food.name = known.name
  AND food.micronutrients = '{}'::jsonb;
`
}

if (process.argv[2] === "sql") process.stdout.write(buildSql())
if (process.argv[2] === "table") {
  for (const f of buildFoods()) {
    const m = f.micronutrients
    console.log(`${f.name} [${f.size} ${f.unit}] ${f.calories} P${f.protein} C${f.carbs} F${f.fat} fib${m.fiber} Na${m.sodium} Ca${m.calcium} Fe${m.iron} C${m.vitaminC} B12 ${m.vitaminB12}`)
  }
}
