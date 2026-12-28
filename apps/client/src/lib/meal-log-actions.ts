"use server"

import { revalidatePath } from "next/cache"

import { createClient } from "@formfit/shared/supabase/server"

import {
  type LogActionResult,
  SESSION_EXPIRED,
  getClientId,
  isUuid,
  optionalNumber,
  saveFailed,
} from "@/lib/log-action-utils"

export type MealChange = {
  mealId: string
  /** The client's own calendar day, YYYY-MM-DD. */
  date: string
  eaten: boolean
  /** Servings eaten, by plan food item id. */
  quantities: Record<string, number>
}

const KNOWN_ERRORS: [string, string][] = [
  [
    "not in your current plan",
    "Your coach updated this plan. Refresh the page to log the latest version.",
  ],
  ["only be logged for today", "That day has passed. Refresh the page to log today."],
]

export async function saveMeals(
  changes: MealChange[]
): Promise<LogActionResult> {
  const clientId = await getClientId()
  if (!clientId) return { ok: false, error: SESSION_EXPIRED }

  // Server actions accept any POST body, so check every field.
  const input = Array.isArray(changes) ? changes : []
  if (input.length > 50) return { ok: false, error: "Too many meals at once." }

  const supabase = await createClient()
  for (const change of input) {
    if (!isUuid(change?.mealId) || !/^\d{4}-\d{2}-\d{2}$/.test(String(change.date))) {
      return { ok: false, error: "That meal isn't in your plan." }
    }
    const quantities: Record<string, number> = {}
    for (const [foodItemId, value] of Object.entries(change.quantities ?? {})) {
      const quantity = optionalNumber(value, 100)
      if (!isUuid(foodItemId) || quantity == null) {
        return { ok: false, error: "Quantities must be between 0 and 100." }
      }
      quantities[foodItemId] = quantity
    }

    const { error } = await supabase.rpc("save_meal_log", {
      p_meal_id: change.mealId,
      p_date: change.date,
      p_eaten: change.eaten === true,
      p_quantities: quantities,
    })
    if (error) {
      const known = KNOWN_ERRORS.find(([text]) => error.message.includes(text))
      return known ? { ok: false, error: known[1] } : saveFailed(error.message)
    }
  }

  revalidatePath(`/${clientId}`, "layout")
  return { ok: true }
}
