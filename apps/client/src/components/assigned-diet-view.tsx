"use client"

import { useCallback, useState } from "react"
import { Apple, Check } from "lucide-react"
import { cn } from "cn"

import { usePortal } from "@/components/portal-context"
import { SaveStatus } from "@/components/save-status"
import { type MealChange, saveMeals } from "@/lib/meal-log-actions"
import { useAutosave } from "@/lib/use-autosave"
import { useToday } from "@/lib/use-today"
import { Badge } from "@formfit/ui/badge"
import { Checkbox } from "@formfit/ui/checkbox"
import { Input } from "@formfit/ui/input"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@formfit/ui/card"
import {
  type MealLogEntry,
  type SavedMealLog,
  createMealLogEntry,
  getDailyMealLogNutrition,
  getFoodLogNutrition,
  getMealLogNutrition,
  getPrescribedMealNutrition,
  mergeSavedMeals,
} from "@formfit/shared/portal-data"
import { type DietPlan, getPlanNutrition } from "@formfit/shared/diet-plans-data"

function MacroChip({
  label,
  value,
  unit = "g",
}: {
  label: string
  value: number
  unit?: string
}) {
  return (
    <div className="rounded-lg bg-muted/60 px-3 py-2 text-center">
      <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <p className="mt-0.5 text-sm font-medium tabular-nums">
        {value}
        {unit}
      </p>
    </div>
  )
}

function MacroBar({
  label,
  value,
  target,
  unit,
}: {
  label: string
  value: number
  target: number
  unit: string
}) {
  const percent =
    target <= 0 ? 0 : Math.min(100, Math.round((value / target) * 100))

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums">
          {value}
          <span className="font-normal text-muted-foreground">
            {" "}
            / {target}
            {unit}
          </span>
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  )
}

function NoDietPlan() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-medium tracking-tight">Diet</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your assigned nutrition plan
        </p>
      </div>
      <Card className="shadow-none">
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-muted">
            <Apple className="size-5 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <p className="font-medium">No diet plan assigned</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Your coach hasn&apos;t assigned a diet plan yet. Your meals and
              targets will show up here once they do.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function QuantityInput({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string
  value: number
  disabled: boolean
  onChange: (value: number) => void
}) {
  // Holds what's typed, so the field can be cleared while entering a number.
  const [draft, setDraft] = useState<string | null>(null)

  return (
    <Input
      type="number"
      inputMode="decimal"
      min={0}
      max={100}
      step={0.25}
      className="h-9 w-24 text-base tabular-nums"
      aria-label={label}
      value={draft ?? value}
      disabled={disabled}
      onChange={(event) => {
        const text = event.target.value
        const number = Number(text)
        setDraft(text)
        if (text === "" || !Number.isFinite(number)) return
        onChange(Math.min(100, Math.max(0, Math.round(number * 100) / 100)))
      }}
      onBlur={() => setDraft(null)}
    />
  )
}

/**
 * `plan` and `saved` come from the server for signed-in clients. Without them
 * (demo portal), the plan and logs come from the browser's sample data.
 */
export function AssignedDietView({
  plan,
  saved = [],
}: {
  plan?: DietPlan | null
  saved?: SavedMealLog[]
}) {
  const today = useToday()
  if (plan === undefined) return <DemoDiet />
  if (plan === null) return <NoDietPlan />
  // A new day, or a plan the coach just edited, starts from a fresh log.
  return (
    <LiveDiet
      key={`${today}:${plan.meals.map((meal) => meal.id).join()}`}
      plan={plan}
      today={today}
      saved={saved}
    />
  )
}

function DemoDiet() {
  const { dietPlan, todayMealLog, updateMealEntry } = usePortal()
  if (!dietPlan) return <NoDietPlan />
  return (
    <DietLog
      dietPlan={dietPlan}
      meals={todayMealLog?.meals ?? dietPlan.meals.map(createMealLogEntry)}
      onChange={(meal) => updateMealEntry(meal.mealId, () => meal)}
    />
  )
}

function saveChanges(changes: Map<string, MealChange>) {
  return saveMeals([...changes.values()])
}

/** Signed-in clients: today's meals live in the database and save as they go. */
function LiveDiet({
  plan,
  today,
  saved,
}: {
  plan: DietPlan
  today: string
  saved: SavedMealLog[]
}) {
  const [meals, setMeals] = useState(() => mergeSavedMeals(plan, today, saved))
  const { status, error, queue, flush } = useAutosave(saveChanges)

  const planMealIds = new Set(plan.meals.map((meal) => meal.id))
  const earlier = saved.filter(
    (meal) => meal.date === today && meal.eaten && !planMealIds.has(meal.mealId)
  )

  const handleChange = useCallback(
    (meal: MealLogEntry) => {
      setMeals((current) =>
        current.map((item) => (item.mealId === meal.mealId ? meal : item))
      )
      queue(meal.mealId, {
        mealId: meal.mealId,
        date: today,
        eaten: meal.eaten,
        quantities: Object.fromEntries(
          meal.foods.map((food) => [food.foodItemId, food.actualQuantity])
        ),
      })
    },
    [queue, today]
  )

  return (
    <DietLog
      dietPlan={plan}
      meals={meals}
      earlier={earlier}
      status={<SaveStatus status={status} error={error} onRetry={flush} />}
      onChange={handleChange}
    />
  )
}

function DietLog({
  dietPlan,
  meals,
  earlier = [],
  status,
  onChange,
}: {
  dietPlan: DietPlan
  meals: MealLogEntry[]
  /** Eaten today, before the coach changed the plan. */
  earlier?: MealLogEntry[]
  status?: React.ReactNode
  onChange: (meal: MealLogEntry) => void
}) {
  const consumed = getDailyMealLogNutrition({ meals: [...earlier, ...meals] })
  const prescribedTotals = getPlanNutrition(dietPlan)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-medium tracking-tight">{dietPlan.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {dietPlan.goal}
          {dietPlan.description ? ` · ${dietPlan.description}` : null}
        </p>
      </div>

      <Card className="shadow-none">
        <CardHeader className="border-b">
          <CardTitle>Daily targets</CardTitle>
          <CardDescription>
            What your coach wants you to aim for, and what you&apos;ve logged
            today
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-(--card-spacing)">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <MacroChip
              label="Calories"
              value={dietPlan.calorieTarget}
              unit=" kcal"
            />
            <MacroChip label="Protein" value={dietPlan.proteinTarget} />
            <MacroChip label="Carbs" value={dietPlan.carbsTarget} />
            <MacroChip label="Fat" value={dietPlan.fatTarget} />
          </div>

          <div className="space-y-3 border-t border-border pt-4">
              <p className="text-sm font-medium">Logged today</p>
              <MacroBar
                label="Calories"
                value={consumed.calories}
                target={dietPlan.calorieTarget}
                unit=" kcal"
              />
              <div className="grid gap-3 sm:grid-cols-3">
                <MacroBar
                  label="Protein"
                  value={consumed.protein}
                  target={dietPlan.proteinTarget}
                  unit="g"
                />
                <MacroBar
                  label="Carbs"
                  value={consumed.carbs}
                  target={dietPlan.carbsTarget}
                  unit="g"
                />
                <MacroBar
                  label="Fat"
                  value={consumed.fat}
                  target={dietPlan.fatTarget}
                  unit="g"
                />
              </div>
            </div>

          {prescribedTotals ? (
            <p className="text-xs text-muted-foreground">
              Plan foods total ~{prescribedTotals.calories} kcal when eaten as
              prescribed.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <div id="log" className="space-y-3">
        <div className="sticky top-[3.25rem] z-20 -mx-4 flex flex-wrap items-center justify-between gap-2 bg-muted/30 px-4 py-2 backdrop-blur md:top-0 md:mx-0 md:rounded-xl">
          <h2 className="text-sm font-medium">Meals</h2>
          {status}
        </div>

        {earlier.map((meal) => (
          <div
            key={meal.mealId}
            className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-3 text-sm"
          >
            <span>
              <span className="font-medium">{meal.mealName}</span>
              <span className="block text-xs text-muted-foreground">
                Eaten today, before your plan was updated
              </span>
            </span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {getMealLogNutrition(meal).calories} kcal
            </span>
          </div>
        ))}

        {dietPlan.meals.map((meal, index) => {
          const mealLog =
            meals.find((item) => item.mealId === meal.id) ??
            createMealLogEntry(meal)
          const prescribed = getPrescribedMealNutrition(meal)
          const actual = getMealLogNutrition(mealLog)
          const eaten = mealLog.eaten

          return (
            <Card
              key={meal.id}
              className={cn("shadow-none", eaten && "border-primary/40")}
            >
              <CardHeader className="border-b">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <span className="text-muted-foreground">
                        {index + 1}.
                      </span>
                      {meal.name}
                    </CardTitle>
                    <CardDescription className="mt-1">
                      {meal.timing || "Anytime"}
                      {" · "}
                      Prescribed {prescribed.calories} kcal
                    </CardDescription>
                  </div>
                  {eaten ? (
                    <Badge className="gap-1">
                      <Check className="size-3" />
                      Eaten
                    </Badge>
                  ) : (
                    <Badge variant="secondary">Pending</Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4 pt-(--card-spacing)">
                {meal.notes ? (
                  <p className="text-xs text-muted-foreground">
                    Coach: {meal.notes}
                  </p>
                ) : null}

                <div className="space-y-3">
                  {meal.foods.map((food) => {
                    const foodLog = mealLog.foods.find(
                      (item) => item.foodItemId === food.id
                    )
                    const quantity =
                      foodLog?.actualQuantity ?? food.quantity
                    const nutrition = foodLog
                      ? getFoodLogNutrition(foodLog)
                      : getPrescribedMealNutrition({
                          ...meal,
                          foods: [food],
                        })

                    return (
                      <div
                        key={food.id}
                        className="rounded-lg border border-border p-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium">{food.name}</p>
                            <p className="text-xs text-muted-foreground">
                              Serving {food.servingSize}
                              {" · "}
                              Prescribed ×{food.quantity}
                            </p>
                          </div>
                          <p className="shrink-0 text-sm tabular-nums text-muted-foreground">
                            {nutrition.calories} kcal
                          </p>
                        </div>
                        {food.notes ? (
                          <p className="mt-2 text-xs text-muted-foreground">
                            Coach note: {food.notes}
                          </p>
                        ) : null}
                        <div className="mt-3 flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">
                            Actual qty
                          </span>
                          <QuantityInput
                            label={`${food.name} servings eaten`}
                            value={quantity}
                            disabled={!eaten}
                            onChange={(actualQuantity) =>
                              onChange({
                                ...mealLog,
                                foods: mealLog.foods.map((item) =>
                                  item.foodItemId === food.id
                                    ? { ...item, actualQuantity }
                                    : item
                                ),
                              })
                            }
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                  <p className="text-sm text-muted-foreground">
                    {eaten
                      ? `Logged ${actual.calories} kcal · P ${actual.protein}g · C ${actual.carbs}g · F ${actual.fat}g`
                      : "Mark as eaten to log quantities"}
                  </p>
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                    <Checkbox
                      checked={eaten}
                      onCheckedChange={(value) => {
                        onChange({ ...mealLog, eaten: value === true })
                      }}
                    />
                    Mark eaten
                  </label>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
