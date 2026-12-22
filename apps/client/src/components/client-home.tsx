"use client"

import Link from "next/link"
import { Apple, Dumbbell, LineChart } from "lucide-react"

import type { DietPlan } from "@formfit/shared/diet-plans-data"
import {
  formatSessionDate,
  getLatestProgressEntry,
} from "@formfit/shared/portal-data"
import type { WorkoutPlan } from "@formfit/shared/workouts-data"
import { Button } from "@formfit/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@formfit/ui/card"

import { usePortal } from "@/components/portal-context"

/** Home for signed-in clients: the plans their coach assigned. */
export function ClientHome({
  workoutPlan,
  dietPlan,
}: {
  workoutPlan: WorkoutPlan | null
  dietPlan: DietPlan | null
}) {
  const { client, clientId, progressEntries } = usePortal()
  if (!client) return null

  const base = `/${clientId}`
  const firstName = client.fullName.split(" ")[0] || client.fullName
  const latestProgress = getLatestProgressEntry(progressEntries)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-medium tracking-tight">Hi, {firstName}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          The plans your coach has set for you.
        </p>
      </div>

      <Card className="shadow-none">
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2">
            <Dumbbell className="size-4 text-primary" />
            Workout plan
          </CardTitle>
          <CardDescription>
            {workoutPlan
              ? `${workoutPlan.name} · ${workoutPlan.goal}`
              : "No workout plan assigned"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-(--card-spacing)">
          {!workoutPlan ? (
            <p className="text-sm text-muted-foreground">
              Your coach hasn&apos;t assigned a workout plan yet. It will show
              up here once they do.
            </p>
          ) : (
            <>
              <ul className="divide-y divide-border">
                {workoutPlan.days.map((day) => (
                  <li
                    key={day.id}
                    className="flex items-center justify-between gap-3 py-2 text-sm first:pt-0 last:pb-0"
                  >
                    <span className="min-w-0 truncate">
                      <span className="font-medium">{day.name}</span>
                      <span className="text-muted-foreground">
                        {" "}
                        · {day.focus}
                      </span>
                    </span>
                    <span className="shrink-0 text-muted-foreground">
                      {day.isRestDay
                        ? "Rest"
                        : `${day.exercises.length} ${day.exercises.length === 1 ? "exercise" : "exercises"}`}
                    </span>
                  </li>
                ))}
              </ul>
              <Button
                nativeButton={false}
                className="w-full sm:w-auto"
                render={<Link href={`${base}/workouts`} />}
              >
                View workout plan
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2">
            <Apple className="size-4 text-primary" />
            Diet plan
          </CardTitle>
          <CardDescription>
            {dietPlan
              ? `${dietPlan.name} · ${dietPlan.goal}`
              : "No diet plan assigned"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-(--card-spacing)">
          {!dietPlan ? (
            <p className="text-sm text-muted-foreground">
              Your coach hasn&apos;t assigned a diet plan yet. It will show up
              here once they do.
            </p>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                {[
                  ["Calories", `${dietPlan.calorieTarget} kcal`],
                  ["Protein", `${dietPlan.proteinTarget}g`],
                  ["Carbs", `${dietPlan.carbsTarget}g`],
                  ["Fat", `${dietPlan.fatTarget}g`],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="mt-0.5 font-medium tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <Button
                nativeButton={false}
                className="w-full sm:w-auto"
                render={<Link href={`${base}/diet`} />}
              >
                View diet plan
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <LineChart className="size-4 text-primary" />
            Progress
          </CardTitle>
          <CardDescription>
            {latestProgress
              ? `${latestProgress.weight} kg · logged ${formatSessionDate(latestProgress.date)}`
              : "No progress entries yet."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            nativeButton={false}
            variant="outline"
            size="sm"
            render={<Link href={`${base}/progress`} />}
          >
            Open progress
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
