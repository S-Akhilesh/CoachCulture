"use client"

import { useSyncExternalStore } from "react"
import { ChevronDown } from "lucide-react"

import { type CheckIn, weekLabel } from "@formfit/shared/check-ins"
import { formatDisplayDate } from "@formfit/shared/clients-data"
import {
  type MealDay,
  type ProgressEntry,
  type WorkoutSession,
  type WorkoutSetLog,
  formatSessionDate,
  getLatestProgressEntry,
  getMealLogNutrition,
  getSessionProgress,
  getWeightPoints,
  getWeightTrend,
} from "@formfit/shared/portal-data"
import { type ProgressPhoto, groupPhotosByDay } from "@formfit/shared/progress-photos"
import { Badge } from "@formfit/ui/badge"
import { Card, CardContent } from "@formfit/ui/card"
import { CheckInAnswers } from "@formfit/ui/check-in-answers"
import { PhotoCompare, PhotoHistory } from "@formfit/ui/progress-photos"
import { WeightChart } from "@formfit/ui/weight-chart"

const noSubscription = () => () => {}

/** The day in the coach's time zone, which the server doesn't know. */
function LocalDay({ iso }: { iso: string }) {
  return useSyncExternalStore(
    noSubscription,
    () => formatSessionDate(iso),
    () => ""
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-border px-4 py-12 text-center text-sm text-muted-foreground">
      {children}
    </p>
  )
}

/** A row that opens to show what was logged. */
function LogRow({
  title,
  detail,
  aside,
  open,
  children,
}: {
  title: React.ReactNode
  detail: React.ReactNode
  aside: React.ReactNode
  open: boolean
  children: React.ReactNode
}) {
  return (
    <details
      open={open}
      className="group rounded-xl border border-border bg-card"
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1">
          <p className="font-medium break-words">{title}</p>
          <p className="text-xs text-muted-foreground">{detail}</p>
        </div>
        {aside}
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-3 border-t border-border px-4 py-3">{children}</div>
    </details>
  )
}

function describeSet(set: WorkoutSetLog) {
  if (!set.completed) return "Skipped"
  const reps = `${set.actualReps ?? "–"} reps`
  return set.actualWeight == null ? reps : `${reps} × ${set.actualWeight} kg`
}

export function WorkoutsPanel({ sessions }: { sessions: WorkoutSession[] }) {
  if (sessions.length === 0) {
    return <Empty>No workouts logged yet.</Empty>
  }
  return (
    <div className="space-y-2">
      {sessions.map((session, index) => {
        const progress = getSessionProgress(session)
        const finished = session.status === "completed"
        return (
          <LogRow
            key={session.id}
            open={index === 0}
            title={`${session.dayName} · ${session.dayFocus}`}
            detail={
              <>
                <LocalDay iso={session.completedAt ?? session.startedAt} />
                {` · ${session.planName}`}
              </>
            }
            aside={
              <Badge variant={finished ? "secondary" : "outline"}>
                {finished ? "" : "In progress · "}
                {progress.completedSets}/{progress.totalSets} sets
              </Badge>
            }
          >
            {session.exercises.map((exercise) => (
              <div
                key={exercise.exerciseId}
                className="grid gap-1 sm:grid-cols-2 sm:gap-4"
              >
                <div>
                  <p className="text-sm font-medium">{exercise.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Planned {exercise.prescribedSets} × {exercise.prescribedReps}
                  </p>
                </div>
                <ol className="space-y-0.5 text-sm tabular-nums">
                  {exercise.sets.map((set) => (
                    <li key={set.setNumber} className="flex gap-3">
                      <span className="w-10 shrink-0 text-muted-foreground">
                        Set {set.setNumber}
                      </span>
                      <span className={set.completed ? "" : "text-muted-foreground"}>
                        {finished || set.completed ? describeSet(set) : "Not done yet"}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
            {session.notes ? (
              <p className="border-t border-border pt-3 text-sm whitespace-pre-wrap">
                <span className="text-muted-foreground">Client’s notes: </span>
                {session.notes}
              </p>
            ) : null}
          </LogRow>
        )
      })}
    </div>
  )
}

export function MealsPanel({ days }: { days: MealDay[] }) {
  if (days.length === 0) {
    return <Empty>No meals logged in the last 30 days.</Empty>
  }
  return (
    <div className="space-y-2">
      {days.map((day, index) => (
        <LogRow
          key={day.date}
          open={index === 0}
          title={formatSessionDate(day.date)}
          detail={`${day.meals.length} ${day.meals.length === 1 ? "meal" : "meals"} · P ${day.nutrition.protein}g · C ${day.nutrition.carbs}g · F ${day.nutrition.fat}g`}
          aside={
            <span className="shrink-0 text-right text-sm tabular-nums">
              {day.nutrition.calories}
              {day.calorieTarget ? ` / ${day.calorieTarget}` : ""} kcal
            </span>
          }
        >
          {day.meals.map((meal) => (
            <div key={meal.mealId} className="space-y-1">
              <div className="flex justify-between gap-3 text-sm font-medium">
                <p>{meal.mealName}</p>
                <p className="shrink-0 tabular-nums">
                  {getMealLogNutrition(meal).calories} kcal
                </p>
              </div>
              <ul className="space-y-0.5 text-sm text-muted-foreground">
                {meal.foods.map((food) => (
                  <li key={food.foodItemId}>
                    {food.name} · {food.actualQuantity} × {food.servingSize}
                    {food.actualQuantity !== food.prescribedQuantity
                      ? ` (planned ${food.prescribedQuantity})`
                      : ""}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </LogRow>
      ))}
    </div>
  )
}

export function CheckInsPanel({ checkIns }: { checkIns: CheckIn[] }) {
  if (checkIns.length === 0) return <Empty>No weekly check-ins yet.</Empty>
  return (
    <ul className="space-y-3">
      {checkIns.map((checkIn) => (
        <li key={checkIn.week} className="space-y-3 rounded-xl border border-border bg-card p-4">
          <h3 className="text-sm font-medium">Week ending {weekLabel(checkIn.week)}</h3>
          <CheckInAnswers checkIn={checkIn} />
        </li>
      ))}
    </ul>
  )
}

export function ProgressPanel({ entries }: { entries: ProgressEntry[] }) {
  const latest = getLatestProgressEntry(entries)
  if (!latest) return <Empty>No weight or measurements logged yet.</Empty>

  const trend = getWeightTrend(entries)
  const cm = (value: number | null) => (value == null ? "–" : `${value} cm`)

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-sm text-muted-foreground">Latest weight</p>
            <p className="text-3xl font-semibold tracking-tight">
              {latest.weight} kg
            </p>
            <p className="text-xs text-muted-foreground">
              {formatDisplayDate(latest.date)}
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="space-y-1">
            <p className="text-sm text-muted-foreground">Change</p>
            <p className="text-3xl font-semibold tracking-tight">
              {trend ? `${trend.delta > 0 ? "+" : ""}${trend.delta} kg` : "–"}
            </p>
            <p className="text-xs text-muted-foreground">
              {trend
                ? `Since ${formatDisplayDate(trend.fromDate)}`
                : "Needs at least two entries"}
            </p>
          </CardContent>
        </Card>
      </div>

      <WeightChart points={getWeightPoints(entries)} />

      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {entries.map((entry) => (
          <li key={entry.id} className="space-y-1 px-4 py-3">
            <div className="flex justify-between gap-3 text-sm">
              <span className="font-medium tabular-nums">{entry.weight} kg</span>
              <span className="text-muted-foreground">
                {formatDisplayDate(entry.date)}
              </span>
            </div>
            {entry.waist ?? entry.chest ?? entry.hips ? (
              <p className="text-xs text-muted-foreground tabular-nums">
                Waist {cm(entry.waist)} · Chest {cm(entry.chest)} · Hips{" "}
                {cm(entry.hips)}
              </p>
            ) : null}
            {entry.notes ? (
              <p className="text-sm whitespace-pre-wrap">{entry.notes}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function PhotosPanel({
  photos,
  entries,
}: {
  photos: ProgressPhoto[]
  entries: ProgressEntry[]
}) {
  if (photos.length === 0) {
    return <Empty>No progress photos yet. Clients add them under Progress in their app.</Empty>
  }
  const days = groupPhotosByDay(photos, entries)
  return (
    <div className="space-y-8">
      <section className="max-w-2xl space-y-3">
        <h3 className="font-medium">Compare</h3>
        <PhotoCompare days={days} />
      </section>
      <section className="space-y-3">
        <h3 className="font-medium">All photos</h3>
        <PhotoHistory days={days} />
      </section>
    </div>
  )
}
