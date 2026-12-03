"use server"

import {
  type DietPlanDraft,
  validateDietPlanDraft,
} from "@formfit/shared/diet-plans-data"
import { getDietPlan } from "@formfit/shared/coach/diets"
import { createClient } from "@formfit/shared/supabase/server"

import {
  type PlanActionResult,
  PLAN_GONE,
  SESSION_EXPIRED,
  UUID_RE,
  cleanClientIds,
  friendlyError,
  getCoachId,
  revalidatePlans,
} from "@/lib/plan-action-utils"

const revalidateDiets = (planId?: string) => revalidatePlans("/diet-plans", planId)

/** Rebuilds the draft from known fields only: server actions accept any POST body. */
function sanitizeDraft(input: DietPlanDraft): DietPlanDraft {
  const text = (value: unknown) => (typeof value === "string" ? value : "")
  const num = (value: unknown, fallback: number) => {
    const number = Number(value)
    return Number.isFinite(number) ? number : fallback
  }
  const round = (value: number, decimals: number) =>
    Math.round(value * 10 ** decimals) / 10 ** decimals

  const meals = Array.isArray(input?.meals) ? input.meals : []

  return {
    name: text(input?.name).trim(),
    goal: text(input?.goal).trim() as DietPlanDraft["goal"],
    description: text(input?.description).trim(),
    calorieTarget: Math.round(num(input?.calorieTarget, 0)),
    proteinTarget: round(num(input?.proteinTarget, 0), 1),
    carbsTarget: round(num(input?.carbsTarget, 0), 1),
    fatTarget: round(num(input?.fatTarget, 0), 1),
    status: "draft",
    assignedClientIds: [],
    meals: meals.map((meal) => {
      const foods = Array.isArray(meal?.foods) ? meal.foods : []
      return {
        id: "",
        name: text(meal?.name).trim(),
        timing: text(meal?.timing).trim(),
        notes: text(meal?.notes).trim(),
        foods: foods.map((food) => ({
          id: "",
          foodId: text(food?.foodId),
          name: text(food?.name),
          servingSize: "",
          quantity: round(num(food?.quantity, 1), 2),
          baseCalories: 0,
          baseProtein: 0,
          baseCarbs: 0,
          baseFat: 0,
          notes: text(food?.notes).trim(),
        })),
      }
    }),
  }
}

export async function saveDietPlan(
  planId: string | null,
  input: DietPlanDraft,
  publish: boolean
): Promise<PlanActionResult<{ id: string }>> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }
  if (planId !== null && !UUID_RE.test(planId)) return { ok: false, error: PLAN_GONE }

  const draft = sanitizeDraft(input)
  const problem = validateDietPlanDraft(draft)
  if (problem) return { ok: false, error: problem }

  for (const meal of draft.meals) {
    for (const food of meal.foods) {
      if (!UUID_RE.test(food.foodId)) {
        return {
          ok: false,
          error: `${food.name || "A food"} isn't from your library. Remove it and add it again.`,
        }
      }
    }
  }

  const payload = {
    name: draft.name,
    goal: draft.goal,
    description: draft.description,
    calorieTarget: draft.calorieTarget,
    proteinTarget: draft.proteinTarget,
    carbsTarget: draft.carbsTarget,
    fatTarget: draft.fatTarget,
    meals: draft.meals.map((meal, index) => ({
      name: meal.name || `Meal ${index + 1}`,
      timing: meal.timing,
      notes: meal.notes,
      foods: meal.foods.map((food) => ({
        foodId: food.foodId,
        quantity: food.quantity,
        notes: food.notes,
      })),
    })),
  }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc("save_diet_plan", {
    p_plan_id: planId,
    p_plan: payload,
    p_publish: publish === true,
  })

  if (error || !data) return { ok: false, error: friendlyError(error?.message ?? "no id") }

  revalidateDiets(data)
  return { ok: true, data: { id: data } }
}

export async function duplicateDietPlan(
  planId: string
): Promise<PlanActionResult<{ id: string; name: string }>> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }
  if (!UUID_RE.test(planId)) return { ok: false, error: PLAN_GONE }

  const source = await getDietPlan(coachId, planId).catch(() => null)
  if (!source) return { ok: false, error: PLAN_GONE }

  const name = `${source.name} (Copy)`.slice(0, 120)
  const result = await saveDietPlan(null, { ...source, name }, false)
  if (!result.ok) return result
  return { ok: true, data: { id: result.data.id, name } }
}

export async function deleteDietPlan(
  planId: string
): Promise<PlanActionResult<{ outcome: "deleted" | "archived" }>> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }
  if (!UUID_RE.test(planId)) return { ok: false, error: PLAN_GONE }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc("delete_diet_plan", { p_plan_id: planId })
  if (error) return { ok: false, error: friendlyError(error.message) }

  revalidateDiets(planId)
  return { ok: true, data: { outcome: data === "archived" ? "archived" : "deleted" } }
}

export async function setDietPlanClients(
  planId: string,
  clientIds: string[]
): Promise<PlanActionResult> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }
  if (!UUID_RE.test(planId)) return { ok: false, error: PLAN_GONE }

  const ids = cleanClientIds(clientIds)
  if (!ids) return { ok: false, error: "Some of those clients aren't on your roster." }

  const supabase = await createClient()
  const { error } = await supabase.rpc("set_diet_plan_clients", {
    p_plan_id: planId,
    p_client_ids: ids,
  })
  if (error) return { ok: false, error: friendlyError(error.message) }

  revalidateDiets(planId)
  return { ok: true }
}
