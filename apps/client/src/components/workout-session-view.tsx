"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useState, useTransition } from "react"
import { Play } from "lucide-react"
import { toast } from "sonner"

import { usePortal } from "@/components/portal-context"
import { SaveStatus } from "@/components/save-status"
import { WorkoutLogger, applySets } from "@/components/workout-logger"
import { useAutosave } from "@/lib/use-autosave"
import {
  type SetChange,
  discardWorkout,
  finishWorkout,
  saveWorkout,
  startWorkout,
} from "@/lib/workout-log-actions"
import type { WorkoutSession, WorkoutSetLog } from "@formfit/shared/portal-data"
import type { WorkoutDay } from "@formfit/shared/workouts-data"
import { Button } from "@formfit/ui/button"

/** Opens a workout in the database and goes to it. */
export function StartWorkoutButton({
  dayId,
  children,
}: {
  dayId: string
  children: React.ReactNode
}) {
  const [starting, startTransition] = useTransition()

  return (
    <Button
      disabled={starting}
      onClick={() =>
        startTransition(async () => {
          // Redirects to the workout when it succeeds.
          const result = await startWorkout(dayId)
          if (result && !result.ok) toast.error(result.error)
        })
      }
    >
      <Play data-icon="inline-start" />
      {starting ? "Starting…" : children}
    </Button>
  )
}

/** Shown when a day has no open workout: start one, or explain why not. */
function NoOpenWorkout({
  day,
  startButton,
}: {
  day: WorkoutDay | null
  startButton: React.ReactNode
}) {
  const { clientId } = usePortal()
  const [title, detail] = !day
    ? [
        "Workout not found",
        "It may have been finished, or your coach may have updated your plan.",
      ]
    : day.isRestDay
      ? ["Rest day", `${day.name} is a recovery day, so there's nothing to log.`]
      : [
          `${day.name} · ${day.focus}`,
          `${day.exercises.length} ${day.exercises.length === 1 ? "exercise" : "exercises"}. Start when you're ready.`,
        ]

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-medium">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {day && !day.isRestDay && day.exercises.length > 0 ? startButton : null}
        <Button
          nativeButton={false}
          variant="outline"
          render={<Link href={`/${clientId}/workouts`} />}
        >
          Back to workouts
        </Button>
      </div>
    </div>
  )
}

/** Signed-in clients: the workout lives in the database and saves as they go. */
export function WorkoutSessionPage({
  day,
  session,
}: {
  day: WorkoutDay | null
  session: WorkoutSession | null
}) {
  if (session) return <LiveWorkoutSession key={session.id} initial={session} />
  return (
    <NoOpenWorkout
      day={day}
      startButton={
        day ? (
          <StartWorkoutButton dayId={day.id}>Start workout</StartWorkoutButton>
        ) : null
      }
    />
  )
}

const NOTES_KEY = "notes"

function LiveWorkoutSession({ initial }: { initial: WorkoutSession }) {
  const { clientId } = usePortal()
  const [session, setSession] = useState(initial)
  const [closing, startClosing] = useTransition()
  const [confirmDiscard, setConfirmDiscard] = useState(false)

  const save = useCallback(
    (changes: Map<string, SetChange | string>) => {
      const notes = changes.get(NOTES_KEY)
      return saveWorkout(initial.id, {
        sets: [...changes.values()].filter(
          (change): change is SetChange => typeof change !== "string"
        ),
        ...(typeof notes === "string" ? { notes } : {}),
      })
    },
    [initial.id]
  )
  const { status, error, queue, flush } = useAutosave(save)

  const handleSets = (exerciseId: string, changed: WorkoutSetLog[]) => {
    setSession((current) => applySets(current, exerciseId, changed))
    for (const set of changed) {
      queue(`${exerciseId}:${set.setNumber}`, {
        exerciseId,
        setNumber: set.setNumber,
        actualReps: set.actualReps,
        actualWeight: set.actualWeight,
        completed: set.completed,
      })
    }
  }

  const handleFinish = () =>
    startClosing(async () => {
      if (!(await flush())) {
        toast.error("Your last changes aren't saved yet. Try again.")
        return
      }
      // Redirects to the summary when it succeeds.
      const result = await finishWorkout(initial.id)
      if (result && !result.ok) toast.error(result.error)
    })

  const handleDiscard = () =>
    startClosing(async () => {
      await flush()
      const result = await discardWorkout(initial.id)
      if (result && !result.ok) toast.error(result.error)
    })

  return (
    <WorkoutLogger
      session={session}
      backHref={`/${clientId}/workouts`}
      finishing={closing}
      status={<SaveStatus status={status} error={error} onRetry={flush} />}
      onSetsChange={handleSets}
      onNotesChange={(notes) => {
        setSession((current) => ({ ...current, notes }))
        queue(NOTES_KEY, notes)
      }}
      onFinish={handleFinish}
      actions={
        confirmDiscard ? (
          <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
            <span>Discard this workout? Your coach won&apos;t see it.</span>
            <Button
              size="sm"
              variant="destructive"
              disabled={closing}
              onClick={handleDiscard}
            >
              Discard
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmDiscard(false)}
            >
              Keep going
            </Button>
          </div>
        ) : (
          <Button
            variant="ghost"
            className="w-full text-muted-foreground"
            onClick={() => setConfirmDiscard(true)}
          >
            Discard workout
          </Button>
        )
      }
    />
  )
}

/** Demo portal: the workout is sample data kept in the browser. */
export function DemoWorkoutSession({ dayId }: { dayId: string }) {
  const router = useRouter()
  const {
    clientId,
    workoutPlan,
    startWorkout: startDemoWorkout,
    updateSession,
    finishWorkout: finishDemoWorkout,
    getInProgressSession,
  } = usePortal()
  const day = workoutPlan?.days.find((item) => item.id === dayId) ?? null
  const session = getInProgressSession(dayId)

  if (!session) {
    return (
      <NoOpenWorkout
        day={day}
        startButton={
          day ? (
            <Button onClick={() => startDemoWorkout(day)}>
              <Play data-icon="inline-start" />
              Start workout
            </Button>
          ) : null
        }
      />
    )
  }

  return (
    <WorkoutLogger
      session={session}
      backHref={`/${clientId}/workouts`}
      onSetsChange={(exerciseId, changed) =>
        updateSession(applySets(session, exerciseId, changed))
      }
      onNotesChange={(notes) => updateSession({ ...session, notes })}
      onFinish={() => {
        finishDemoWorkout(session.id)
        router.push(`/${clientId}/workouts/history/${session.id}`)
      }}
    />
  )
}
