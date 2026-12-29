"use client"

import Link from "next/link"
import { ArrowLeft, Check, CheckCircle2 } from "lucide-react"
import { cn } from "cn"

import { ExerciseDemoButton } from "@/components/exercise-demo-button"
import { Badge } from "@formfit/ui/badge"
import { Button } from "@formfit/ui/button"
import { Checkbox } from "@formfit/ui/checkbox"
import { Input } from "@formfit/ui/input"
import { Label } from "@formfit/ui/label"
import { Textarea } from "@formfit/ui/textarea"
import {
  type WorkoutExerciseLog,
  type WorkoutSession,
  type WorkoutSetLog,
  getSessionProgress,
} from "@formfit/shared/portal-data"

/** Reads a number field, keeping it inside what the database accepts. */
function parseEntry(value: string, max: number, decimals: number) {
  const number = Number(value)
  if (value === "" || !Number.isFinite(number)) return null
  const factor = 10 ** decimals
  return Math.min(max, Math.max(0, Math.trunc(number * factor) / factor))
}

/** Puts changed sets back into a session. */
export function applySets(
  session: WorkoutSession,
  exerciseId: string,
  changed: WorkoutSetLog[]
): WorkoutSession {
  const byNumber = new Map(changed.map((set) => [set.setNumber, set]))
  return {
    ...session,
    exercises: session.exercises.map((exercise) => {
      if (exercise.exerciseId !== exerciseId) return exercise
      const sets = exercise.sets.map((set) => byNumber.get(set.setNumber) ?? set)
      return { ...exercise, sets, completed: sets.every((set) => set.completed) }
    }),
  }
}

function ExerciseCard({
  exercise,
  onChangeSet,
  onToggleExercise,
}: {
  exercise: WorkoutExerciseLog
  onChangeSet: (setNumber: number, patch: Partial<WorkoutSetLog>) => void
  onToggleExercise: (completed: boolean) => void
}) {
  const doneSets = exercise.sets.filter((set) => set.completed).length

  return (
    <div
      className={cn(
        "rounded-xl border border-border bg-card p-4",
        exercise.completed && "border-primary/40 bg-primary/5"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{exercise.name}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Prescribed {exercise.prescribedSets} × {exercise.prescribedReps}
            {" · "}
            {exercise.restSeconds}s rest
          </p>
        </div>
        <Badge variant={exercise.completed ? "default" : "secondary"}>
          {doneSets}/{exercise.sets.length}
        </Badge>
      </div>

      {exercise.coachNotes ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Coach: {exercise.coachNotes}
        </p>
      ) : null}

      <div className="mt-2">
        <ExerciseDemoButton name={exercise.name} demo={exercise.demo} />
      </div>

      <div className="mt-4 space-y-2">
        <div className="grid grid-cols-[2rem_1fr_1fr_2.5rem] gap-2 px-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          <span>Set</span>
          <span>Reps</span>
          <span>kg</span>
          <span className="text-center">Done</span>
        </div>
        {exercise.sets.map((set) => (
          <div
            key={set.setNumber}
            className={cn(
              "grid grid-cols-[2rem_1fr_1fr_2.5rem] items-center gap-2 rounded-lg border border-border px-2 py-2",
              set.completed && "bg-muted/60"
            )}
          >
            <span className="text-center text-sm font-medium tabular-nums">
              {set.setNumber}
            </span>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              className="h-10 text-center text-base tabular-nums"
              value={set.actualReps ?? ""}
              aria-label={`${exercise.name} set ${set.setNumber} reps`}
              onChange={(event) =>
                onChangeSet(set.setNumber, {
                  actualReps: parseEntry(event.target.value, 1000, 0),
                })
              }
            />
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              step={0.5}
              className="h-10 text-center text-base tabular-nums"
              value={set.actualWeight ?? ""}
              placeholder="—"
              aria-label={`${exercise.name} set ${set.setNumber} weight in kg`}
              onChange={(event) =>
                onChangeSet(set.setNumber, {
                  actualWeight: parseEntry(event.target.value, 2000, 2),
                })
              }
            />
            <div className="flex justify-center">
              <Checkbox
                checked={set.completed}
                aria-label={`Mark ${exercise.name} set ${set.setNumber} complete`}
                onCheckedChange={(checked) =>
                  onChangeSet(set.setNumber, {
                    completed: checked === true,
                  })
                }
              />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex justify-end">
        <Button
          variant={exercise.completed ? "secondary" : "outline"}
          size="sm"
          onClick={() => onToggleExercise(!exercise.completed)}
        >
          {exercise.completed ? (
            <>
              <CheckCircle2 data-icon="inline-start" />
              Exercise done
            </>
          ) : (
            <>
              <Check data-icon="inline-start" />
              Mark exercise done
            </>
          )}
        </Button>
      </div>
    </div>
  )
}

/** The set-by-set logging screen. The caller decides where changes are kept. */
export function WorkoutLogger({
  session,
  backHref,
  status,
  actions,
  finishing = false,
  onSetsChange,
  onNotesChange,
  onFinish,
}: {
  session: WorkoutSession
  backHref: string
  status?: React.ReactNode
  actions?: React.ReactNode
  finishing?: boolean
  onSetsChange: (exerciseId: string, changed: WorkoutSetLog[]) => void
  onNotesChange: (notes: string) => void
  onFinish: () => void
}) {
  const progress = getSessionProgress(session)

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <Button
          nativeButton={false}
          variant="ghost"
          size="icon-sm"
          className="mt-0.5"
          aria-label="Back to workouts"
          render={<Link href={backHref} />}
        >
          <ArrowLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-medium tracking-tight">
            {session.dayName} · {session.dayFocus}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {session.planName} · In progress
          </p>
        </div>
      </div>

      <div className="sticky top-[3.25rem] z-20 -mx-4 space-y-2 border-b border-border bg-muted/30 px-4 py-3 backdrop-blur md:top-0 md:mx-0 md:rounded-xl md:border">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground">Workout progress</span>
          <span className="font-medium tabular-nums">
            {progress.completedSets}/{progress.totalSets} sets ·{" "}
            {progress.percent}%
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-[width]"
            style={{ width: `${progress.percent}%` }}
          />
        </div>
        {status}
      </div>

      <div className="space-y-4">
        {session.exercises.map((exercise) => (
          <ExerciseCard
            key={exercise.exerciseId}
            exercise={exercise}
            onChangeSet={(setNumber, patch) =>
              onSetsChange(
                exercise.exerciseId,
                exercise.sets
                  .filter((set) => set.setNumber === setNumber)
                  .map((set) => ({ ...set, ...patch }))
              )
            }
            onToggleExercise={(completed) =>
              onSetsChange(
                exercise.exerciseId,
                exercise.sets.map((set) => ({ ...set, completed }))
              )
            }
          />
        ))}
      </div>

      <div className="space-y-2">
        <Label htmlFor="session-notes">Session notes</Label>
        <Textarea
          id="session-notes"
          value={session.notes}
          maxLength={2000}
          placeholder="How did the session feel?"
          className="min-h-24"
          onChange={(event) => onNotesChange(event.target.value)}
        />
      </div>

      <div className="sticky bottom-20 z-20 space-y-2 md:static md:bottom-auto">
        <Button
          className="h-11 w-full text-base"
          disabled={finishing || progress.completedSets === 0}
          onClick={onFinish}
        >
          {finishing
            ? "Finishing…"
            : progress.completedSets === 0
              ? "Tick a set to finish"
              : "Finish workout"}
        </Button>
      </div>
      {actions}
    </div>
  )
}
