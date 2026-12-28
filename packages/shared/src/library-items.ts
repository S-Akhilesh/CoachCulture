/** Exercises and foods a coach adds to their own library. */

export const LIBRARY_LIMITS = {
  name: 120,
  label: 40,
  maxServing: 10000,
  maxCalories: 10000,
  maxMacro: 1000,
  maxMicro: 100000,
} as const

export const EXERCISE_CATEGORIES = [
  "Chest",
  "Back",
  "Shoulders",
  "Biceps",
  "Triceps",
  "Quads",
  "Hamstrings",
  "Glutes",
  "Calves",
  "Core",
  "Cardio",
  "Full Body",
]

export const EQUIPMENT = [
  "None",
  "Barbell",
  "Dumbbells",
  "Kettlebell",
  "Cable Machine",
  "Machine",
  "Smith Machine",
  "EZ Bar",
  "Resistance Band",
  "Bodyweight",
  "Cardio Machine",
]

export const SERVING_UNITS = ["g", "ml", "piece", "slice", "cup", "tbsp", "tsp", "scoop", "serving"]

/** The keys stored in foods.micronutrients. Values are per serving. */
export const MICRONUTRIENTS = [
  { key: "fiber", label: "Fiber", unit: "g" },
  { key: "sugar", label: "Sugar", unit: "g" },
  { key: "saturatedFat", label: "Saturated fat", unit: "g" },
  { key: "cholesterol", label: "Cholesterol", unit: "mg" },
  { key: "sodium", label: "Sodium", unit: "mg" },
  { key: "potassium", label: "Potassium", unit: "mg" },
  { key: "calcium", label: "Calcium", unit: "mg" },
  { key: "iron", label: "Iron", unit: "mg" },
  { key: "magnesium", label: "Magnesium", unit: "mg" },
  { key: "zinc", label: "Zinc", unit: "mg" },
  { key: "vitaminA", label: "Vitamin A", unit: "µg" },
  { key: "vitaminC", label: "Vitamin C", unit: "mg" },
  { key: "vitaminD", label: "Vitamin D", unit: "µg" },
  { key: "vitaminB12", label: "Vitamin B12", unit: "µg" },
] as const

export type MicronutrientKey = (typeof MICRONUTRIENTS)[number]["key"]
/** A missing key means the amount isn't known. */
export type Micronutrients = Partial<Record<MicronutrientKey, number>>

export type ExerciseInput = { name: string; category: string; equipment: string }

export type FoodInput = {
  name: string
  servingAmount: number
  servingUnit: string
  calories: number
  protein: number
  carbs: number
  fat: number
  micronutrients: Micronutrients
}

type Parsed<T> = { ok: true; value: T } | { ok: false; error: string }

const text = (value: unknown) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ") : ""

const amount = (value: unknown, max: number): number | null =>
  typeof value === "number" && value >= 0 && value <= max
    ? Math.round(value * 100) / 100
    : null

/** Uses an existing spelling, so "chest" doesn't become a second category. */
function matchSpelling(value: string, known: string[]) {
  return known.find((item) => item.toLowerCase() === value.toLowerCase()) ?? value
}

function nameProblem(name: string): string | null {
  if (!name) return "Enter a name."
  if (name.length > LIBRARY_LIMITS.name) {
    return `Keep the name under ${LIBRARY_LIMITS.name} characters.`
  }
  return null
}

export function parseExerciseInput(input: ExerciseInput): Parsed<ExerciseInput> {
  const name = text(input?.name)
  const category = matchSpelling(text(input?.category), EXERCISE_CATEGORIES)
  const equipment = matchSpelling(text(input?.equipment) || "None", EQUIPMENT)

  const problem = nameProblem(name)
  if (problem) return { ok: false, error: problem }
  if (!category) return { ok: false, error: "Choose or type a category." }
  if (Math.max(category.length, equipment.length) > LIBRARY_LIMITS.label) {
    return {
      ok: false,
      error: `Keep the category and equipment under ${LIBRARY_LIMITS.label} characters.`,
    }
  }
  return { ok: true, value: { name, category, equipment } }
}

export function parseFoodInput(input: FoodInput): Parsed<FoodInput> {
  const name = text(input?.name)
  const problem = nameProblem(name)
  if (problem) return { ok: false, error: problem }

  const servingAmount = amount(input.servingAmount, LIBRARY_LIMITS.maxServing)
  const servingUnit = text(input.servingUnit)
  if (!servingAmount) return { ok: false, error: "Enter a serving size above 0." }
  if (!servingUnit || servingUnit.length > LIBRARY_LIMITS.label) {
    return { ok: false, error: "Enter a serving unit, such as g or piece." }
  }

  const calories = amount(input.calories, LIBRARY_LIMITS.maxCalories)
  if (calories === null) {
    return { ok: false, error: `Enter calories from 0 to ${LIBRARY_LIMITS.maxCalories}.` }
  }
  const protein = amount(input.protein, LIBRARY_LIMITS.maxMacro)
  const carbs = amount(input.carbs, LIBRARY_LIMITS.maxMacro)
  const fat = amount(input.fat, LIBRARY_LIMITS.maxMacro)
  if (protein === null || carbs === null || fat === null) {
    return {
      ok: false,
      error: `Enter protein, carbs and fat from 0 to ${LIBRARY_LIMITS.maxMacro} g.`,
    }
  }

  const micronutrients: Micronutrients = {}
  for (const { key, label } of MICRONUTRIENTS) {
    const value = input.micronutrients?.[key]
    if (value === undefined || value === null) continue
    const checked = amount(value, LIBRARY_LIMITS.maxMicro)
    if (checked === null) {
      return { ok: false, error: `${label} must be from 0 to ${LIBRARY_LIMITS.maxMicro}.` }
    }
    micronutrients[key] = checked
  }

  return {
    ok: true,
    // Calories are shown as whole numbers everywhere.
    value: { name, servingAmount, servingUnit, calories: Math.round(calories), protein, carbs, fat, micronutrients },
  }
}

/** Keeps only known keys with usable numbers from the stored JSON. */
export function readMicronutrients(stored: unknown): Micronutrients {
  const result: Micronutrients = {}
  if (typeof stored !== "object" || stored === null) return result
  for (const { key } of MICRONUTRIENTS) {
    const value = (stored as Record<string, unknown>)[key]
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) result[key] = value
  }
  return result
}

/** "Fiber 4 g · Iron 1.2 mg" for a number of servings; empty when none are known. */
export function describeMicronutrients(micros: Micronutrients, quantity = 1): string {
  return MICRONUTRIENTS.flatMap(({ key, label, unit }) => {
    const value = micros[key]
    return value === undefined
      ? []
      : [`${label} ${Math.round(value * quantity * 100) / 100} ${unit}`]
  }).join(" · ")
}
