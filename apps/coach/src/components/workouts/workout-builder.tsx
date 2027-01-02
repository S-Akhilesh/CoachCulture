"use client"

import { useMemo, useRef, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Plus,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"

import { ExerciseEditDialog } from "@/components/workouts/exercise-edit-dialog"
import { ExerciseLibrarySheet } from "@/components/workouts/exercise-library-sheet"
import { saveWorkoutPlan } from "@/lib/workout-actions"
import { Badge } from "@formfit/ui/badge"
import { Button } from "@formfit/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@formfit/ui/card"
import { Checkbox } from "@formfit/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@formfit/ui/dialog"
import { Input } from "@formfit/ui/input"
import { Label } from "@formfit/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@formfit/ui/select"
import { Textarea } from "@formfit/ui/textarea"
import {
  DEFAULT_FOCUS,
  REST_FOCUS,
  applySplit,
  findSplit,
  nextWorkoutDay,
  setTrainingDays,
  trainingFocuses,
  workoutSplits,
} from "@formfit/shared/workout-days"
import {
  WORKOUT_LIMITS,
  type WorkoutDay,
  type WorkoutExercise,
  type WorkoutPlan,
  type WorkoutPlanDraft,
  countExercises,
  countTrainingDays,
  createEmptyDraft,
  createExerciseFromLibrary,
  validateWorkoutPlanDraft,
  workoutGoals,
} from "@formfit/shared/workouts-data"

type BuilderStep = 1 | 2 | 3

/** Something that would lose exercises, waiting for the coach to agree. */
type Confirmation = { title: string; lost: WorkoutDay[]; confirm: () => void }

type WorkoutBuilderProps = {
  initialPlan?: WorkoutPlan
}

function moveItem<T>(items: T[], from: number, to: number) {
  if (to < 0 || to >= items.length) return items
  const next = [...items]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`

/** A day's focus. Left empty, it goes back to the default. */
function FocusInput({
  value,
  onChange,
  ...props
}: {
  id: string
  ref?: React.Ref<HTMLInputElement>
  value: string
  onChange: (focus: string) => void
}) {
  return (
    <Input
      {...props}
      value={value}
      maxLength={WORKOUT_LIMITS.focus}
      placeholder="e.g. Chest & Triceps"
      autoComplete="off"
      onChange={(event) => onChange(event.target.value)}
      onBlur={() => {
        const focus = value.trim() || DEFAULT_FOCUS
        if (focus !== value) onChange(focus)
      }}
    />
  )
}

export function WorkoutBuilder({ initialPlan }: WorkoutBuilderProps) {
  const router = useRouter()
  const [isSaving, startSaving] = useTransition()
  const isPublished = initialPlan?.status === "active"
  const assignedCount = initialPlan?.assignedClientIds.length ?? 0
  const [step, setStep] = useState<BuilderStep>(1)
  const [draft, setDraft] = useState<WorkoutPlanDraft>(() =>
    initialPlan
      ? {
          id: initialPlan.id,
          name: initialPlan.name,
          goal: initialPlan.goal,
          description: initialPlan.description,
          daysPerWeek: initialPlan.daysPerWeek,
          status: initialPlan.status,
          days: initialPlan.days,
          assignedClientIds: initialPlan.assignedClientIds,
        }
      : createEmptyDraft()
  )
  const [activeDayId, setActiveDayId] = useState(
    () => draft.days[0]?.id ?? ""
  )
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [editingExercise, setEditingExercise] =
    useState<WorkoutExercise | null>(null)
  const [errors, setErrors] = useState<{ name?: string; days?: string }>({})

  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const firstFocusRef = useRef<HTMLInputElement>(null)

  const trainingDays = draft.days.filter((day) => !day.isRestDay)
  const split = findSplit(draft.days)

  const activeDay = useMemo(
    () => draft.days.find((day) => day.id === activeDayId) ?? draft.days[0],
    [activeDayId, draft.days]
  )

  function updateDay(dayId: string, updater: (day: WorkoutDay) => WorkoutDay) {
    setDraft((current) => ({
      ...current,
      days: current.days.map((day) =>
        day.id === dayId ? updater(day) : day
      ),
    }))
  }

  /** Runs the change, asking first when days with exercises would be lost. */
  function confirmLoss(title: string, lost: WorkoutDay[], confirm: () => void) {
    if (lost.length === 0) confirm()
    else setConfirmation({ title, lost, confirm })
  }

  function setDays(days: WorkoutDay[]) {
    setDraft((current) => ({ ...current, days }))
  }

  function changeTrainingDays(count: number) {
    const next = setTrainingDays(draft.days, count)
    confirmLoss(
      `Change to ${count} training day${count === 1 ? "" : "s"}?`,
      next.removed,
      () => setDays(next.days)
    )
  }

  function changeRestDay(day: WorkoutDay, isRestDay: boolean) {
    confirmLoss(
      `Make ${day.name.trim() || "this day"} a rest day?`,
      isRestDay && day.exercises.length > 0 ? [day] : [],
      () =>
        updateDay(day.id, (current) => ({
          ...current,
          isRestDay,
          focus: isRestDay ? REST_FOCUS : DEFAULT_FOCUS,
          exercises: isRestDay ? [] : current.exercises,
        }))
    )
  }

  function removeDay(day: WorkoutDay) {
    confirmLoss(
      `Remove ${day.name.trim() || "this day"}?`,
      day.exercises.length > 0 ? [day] : [],
      () => setDays(draft.days.filter((item) => item.id !== day.id))
    )
  }

  function validateDetails() {
    const nextErrors: { name?: string; days?: string } = {}
    if (!draft.name.trim()) nextErrors.name = "Plan name is required"
    if (draft.days.length === 0) {
      nextErrors.days = "Add at least one training day"
    }
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  function goToStep(nextStep: BuilderStep) {
    if (nextStep > 1 && !validateDetails()) {
      setStep(1)
      return
    }
    setStep(nextStep)
  }

  function handleSave(publish: boolean) {
    if (!validateDetails()) {
      setStep(1)
      toast.error("Add a plan name before saving")
      return
    }

    const cleaned: WorkoutPlanDraft = {
      ...draft,
      name: draft.name.trim(),
      description: draft.description.trim(),
      daysPerWeek: Math.min(7, Math.max(1, countTrainingDays(draft))),
    }
    const problem = validateWorkoutPlanDraft(cleaned)
    if (problem) {
      toast.error(problem)
      return
    }

    startSaving(async () => {
      const result = await saveWorkoutPlan(initialPlan?.id ?? null, cleaned, publish)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(
        isPublished
          ? assignedCount > 0
            ? `Saved “${cleaned.name}”. ${assignedCount} client${assignedCount === 1 ? "" : "s"} now see${assignedCount === 1 ? "s" : ""} the new version.`
            : `Saved “${cleaned.name}”`
          : publish
            ? `Published “${cleaned.name}”`
            : `Saved “${cleaned.name}” as draft`
      )
      router.push(`/workouts/${result.data.id}`)
    })
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button
          variant="outline"
          size="sm"
          render={<Link href="/workouts" />}
          className="w-fit"
        >
          <ArrowLeft className="size-4" />
          Back to workouts
        </Button>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 1 as const, label: "1. Details" },
            { id: 2 as const, label: "2. Days & exercises" },
            { id: 3 as const, label: "3. Review" },
          ].map((item) => (
            <Button
              key={item.id}
              size="sm"
              variant={step === item.id ? "default" : "outline"}
              onClick={() => goToStep(item.id)}
            >
              {item.label}
            </Button>
          ))}
        </div>
      </div>

      {step === 1 ? (
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Plan details</CardTitle>
            <CardDescription>
              Start with the basics before building training days.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="plan-name">Workout plan name</Label>
              <Input
                id="plan-name"
                value={draft.name}
                onChange={(event) => {
                  setDraft((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                  setErrors((current) => ({ ...current, name: undefined }))
                }}
                placeholder="Upper/Lower Strength A"
                aria-invalid={Boolean(errors.name)}
              />
              {errors.name ? (
                <p className="text-xs text-destructive">{errors.name}</p>
              ) : null}
            </div>

            <div className="grid gap-2">
              <Label>Goal</Label>
              <Select
                value={draft.goal}
                onValueChange={(value) => {
                  if (!value) return
                  setDraft((current) => ({
                    ...current,
                    goal: value as WorkoutPlanDraft["goal"],
                  }))
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {workoutGoals.map((goal) => (
                    <SelectItem key={goal} value={goal}>
                      {goal}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <p id="training-days" className="text-sm font-medium">
                Training days per week
              </p>
              <div
                role="group"
                aria-labelledby="training-days"
                className="grid max-w-sm grid-cols-7 gap-1.5"
              >
                {[1, 2, 3, 4, 5, 6, 7].map((count) => (
                  <Button
                    key={count}
                    className="w-full px-0"
                    variant={trainingDays.length === count ? "default" : "outline"}
                    aria-pressed={trainingDays.length === count}
                    onClick={() => changeTrainingDays(count)}
                  >
                    {count}
                  </Button>
                ))}
              </div>
              {trainingDays.length > 7 ? (
                <p className="text-xs text-muted-foreground">
                  This plan has {trainingDays.length} training days.
                </p>
              ) : null}
            </div>

            {trainingDays.length > 0 ? (
              <div className="grid gap-2">
                <p id="workout-split" className="text-sm font-medium">
                  Workout split
                </p>
                <div
                  role="group"
                  aria-labelledby="workout-split"
                  className="flex flex-wrap gap-1.5"
                >
                  {workoutSplits.map((option) => (
                    <Button
                      key={option.name}
                      size="sm"
                      variant={split?.name === option.name ? "default" : "outline"}
                      aria-pressed={split?.name === option.name}
                      onClick={() => setDays(applySplit(draft.days, option))}
                    >
                      {option.name}
                    </Button>
                  ))}
                  <Button
                    size="sm"
                    variant={split ? "outline" : "default"}
                    aria-pressed={!split}
                    onClick={() => firstFocusRef.current?.select()}
                  >
                    Custom
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Pick one to start from, then type your own for any day.
                </p>
                <div className="grid gap-2 sm:grid-cols-2 sm:gap-x-6">
                  {trainingDays.map((day, index) => (
                    <div key={day.id} className="flex items-center gap-3">
                      <Label
                        htmlFor={`focus-${day.id}`}
                        className="w-20 shrink-0 truncate font-normal text-muted-foreground"
                      >
                        <span className="truncate">{day.name}</span>
                      </Label>
                      <FocusInput
                        id={`focus-${day.id}`}
                        ref={index === 0 ? firstFocusRef : undefined}
                        value={day.focus}
                        onChange={(focus) =>
                          updateDay(day.id, (current) => ({ ...current, focus }))
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="grid gap-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={draft.description}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
                placeholder="Who this plan is for, progression notes, scheduling tips..."
                className="min-h-28"
              />
            </div>

            <div className="flex justify-end">
              <Button onClick={() => goToStep(2)}>Continue to days</Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {step === 2 ? (
        <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          <Card className="h-fit shadow-none">
            <CardHeader className="gap-3">
              <div>
                <CardTitle className="text-base">Training days</CardTitle>
                <CardDescription>
                  Reorder days and switch between them.
                </CardDescription>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const day = nextWorkoutDay(draft.days)
                  setDraft((current) => ({
                    ...current,
                    days: [...current.days, day],
                  }))
                  setActiveDayId(day.id)
                }}
              >
                <Plus className="size-4" />
                Add day
              </Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {draft.days.map((day, index) => (
                <div
                  key={day.id}
                  className={`rounded-lg border p-2 ${
                    activeDay?.id === day.id
                      ? "border-primary bg-primary/5"
                      : "border-border"
                  }`}
                >
                  <button
                    type="button"
                    className="w-full text-left"
                    onClick={() => setActiveDayId(day.id)}
                  >
                    <p className="text-sm font-medium">{day.name}</p>
                    <p className="text-xs text-muted-foreground">{day.focus}</p>
                  </button>
                  <div className="mt-2 flex gap-1">
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      onClick={() =>
                        setDraft((current) => ({
                          ...current,
                          days: moveItem(current.days, index, index - 1),
                        }))
                      }
                      aria-label="Move day up"
                    >
                      <ArrowUp className="size-3.5" />
                    </Button>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      onClick={() =>
                        setDraft((current) => ({
                          ...current,
                          days: moveItem(current.days, index, index + 1),
                        }))
                      }
                      aria-label="Move day down"
                    >
                      <ArrowDown className="size-3.5" />
                    </Button>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      className="ml-auto text-destructive"
                      onClick={() => removeDay(day)}
                      aria-label="Remove day"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
              {errors.days ? (
                <p className="text-xs text-destructive">{errors.days}</p>
              ) : null}
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="text-base">
                {activeDay ? activeDay.name : "Select a day"}
              </CardTitle>
              <CardDescription>
                Configure the day focus and manage exercises.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {activeDay ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid content-start gap-2">
                      <Label htmlFor="day-name">Day name</Label>
                      <Input
                        id="day-name"
                        value={activeDay.name}
                        maxLength={WORKOUT_LIMITS.dayName}
                        onChange={(event) =>
                          updateDay(activeDay.id, (day) => ({
                            ...day,
                            name: event.target.value,
                          }))
                        }
                      />
                    </div>
                    {activeDay.isRestDay ? null : (
                      <div className="grid min-w-0 content-start gap-2">
                        <Label htmlFor="day-focus">Focus</Label>
                        <FocusInput
                          id="day-focus"
                          value={activeDay.focus}
                          onChange={(focus) =>
                            updateDay(activeDay.id, (day) => ({ ...day, focus }))
                          }
                        />
                      </div>
                    )}
                  </div>

                  {activeDay.isRestDay ? null : (
                    <div
                      role="group"
                      aria-label="Focus ideas"
                      className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
                    >
                      {trainingFocuses.map((focus) => (
                        <Button
                          key={focus}
                          size="sm"
                          className="shrink-0"
                          variant={activeDay.focus === focus ? "default" : "outline"}
                          aria-pressed={activeDay.focus === focus}
                          onClick={() =>
                            updateDay(activeDay.id, (day) => ({ ...day, focus }))
                          }
                        >
                          {focus}
                        </Button>
                      ))}
                    </div>
                  )}

                  <Label className="w-fit">
                    <Checkbox
                      checked={activeDay.isRestDay}
                      onCheckedChange={(checked) =>
                        changeRestDay(activeDay, checked === true)
                      }
                    />
                    Rest day
                  </Label>

                  {activeDay.isRestDay ? (
                    <div className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
                      Rest day selected. No exercises needed.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-medium">
                          Exercises ({activeDay.exercises.length})
                        </p>
                        <Button
                          size="sm"
                          onClick={() => setLibraryOpen(true)}
                        >
                          <Plus className="size-4" />
                          Add exercise
                        </Button>
                      </div>

                      {activeDay.exercises.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
                          No exercises yet. Add from the exercise library.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {activeDay.exercises.map((exercise, index) => (
                            <div
                              key={exercise.id}
                              className="rounded-lg border border-border p-3"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-sm font-medium">
                                    {exercise.name}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {exercise.muscleGroup} · {exercise.equipment}
                                  </p>
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    {exercise.sets} sets · {exercise.reps} reps ·{" "}
                                    {exercise.restSeconds}s rest
                                  </p>
                                  {exercise.notes ? (
                                    <p className="mt-1 text-xs text-muted-foreground">
                                      Note: {exercise.notes}
                                    </p>
                                  ) : null}
                                </div>
                                <div className="flex shrink-0 gap-1">
                                  <Button
                                    size="icon-xs"
                                    variant="ghost"
                                    onClick={() =>
                                      updateDay(activeDay.id, (day) => ({
                                        ...day,
                                        exercises: moveItem(
                                          day.exercises,
                                          index,
                                          index - 1
                                        ),
                                      }))
                                    }
                                    aria-label="Move exercise up"
                                  >
                                    <ArrowUp className="size-3.5" />
                                  </Button>
                                  <Button
                                    size="icon-xs"
                                    variant="ghost"
                                    onClick={() =>
                                      updateDay(activeDay.id, (day) => ({
                                        ...day,
                                        exercises: moveItem(
                                          day.exercises,
                                          index,
                                          index + 1
                                        ),
                                      }))
                                    }
                                    aria-label="Move exercise down"
                                  >
                                    <ArrowDown className="size-3.5" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      setEditingExercise(exercise)
                                    }
                                  >
                                    Edit
                                  </Button>
                                  <Button
                                    size="icon-xs"
                                    variant="ghost"
                                    className="text-destructive"
                                    onClick={() =>
                                      updateDay(activeDay.id, (day) => ({
                                        ...day,
                                        exercises: day.exercises.filter(
                                          (item) => item.id !== exercise.id
                                        ),
                                      }))
                                    }
                                    aria-label="Remove exercise"
                                  >
                                    <Trash2 className="size-3.5" />
                                  </Button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap justify-between gap-2">
                    <Button variant="outline" onClick={() => goToStep(1)}>
                      Back
                    </Button>
                    <Button onClick={() => goToStep(3)}>
                      Continue to review
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Add a training day to get started.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {step === 3 ? (
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Review & save</CardTitle>
            <CardDescription>
              Confirm the plan, then save as draft or publish it.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">
                    {draft.name || "Untitled plan"}
                  </h3>
                  <p className="text-sm text-muted-foreground">{draft.goal}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="secondary">
                    {plural(trainingDays.length, "training day")}
                  </Badge>
                  <Badge variant="secondary">
                    {plural(countExercises(draft), "exercise")}
                  </Badge>
                  <Badge variant="secondary">
                    {draft.assignedClientIds.length} assigned
                  </Badge>
                </div>
              </div>
              {draft.description ? (
                <p className="mt-3 text-sm text-muted-foreground">
                  {draft.description}
                </p>
              ) : null}
            </div>

            <div className="space-y-3">
              {draft.days.map((day) => (
                <div
                  key={day.id}
                  className="rounded-lg border border-border p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium">
                      {day.name} — {day.focus}
                    </p>
                    {day.isRestDay ? (
                      <Badge variant="secondary">Rest</Badge>
                    ) : (
                      <Badge variant="secondary">
                        {plural(day.exercises.length, "exercise")}
                      </Badge>
                    )}
                  </div>
                  {!day.isRestDay && day.exercises.length > 0 ? (
                    <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                      {day.exercises.map((exercise) => (
                        <li key={exercise.id}>
                          {exercise.name} · {exercise.sets}×{exercise.reps}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <Button variant="outline" onClick={() => goToStep(2)}>
                Back to builder
              </Button>
              {isPublished ? (
                <div className="flex flex-col items-start gap-2 sm:items-end">
                  <Button onClick={() => handleSave(true)} disabled={isSaving}>
                    {isSaving ? "Saving..." : "Save changes"}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    {assignedCount > 0
                      ? `Publishes a new version. ${assignedCount} assigned client${assignedCount === 1 ? "" : "s"} move${assignedCount === 1 ? "s" : ""} to it; past workouts keep the old one.`
                      : "Publishes a new version of this plan."}
                  </p>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={() => handleSave(false)}
                    disabled={isSaving}
                  >
                    Save as Draft
                  </Button>
                  <Button onClick={() => handleSave(true)} disabled={isSaving}>
                    {isSaving ? "Saving..." : "Publish Workout"}
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <ExerciseLibrarySheet
        open={libraryOpen}
        onOpenChange={setLibraryOpen}
        onSelect={(exercise) => {
          if (!activeDay || activeDay.isRestDay) return
          updateDay(activeDay.id, (day) => ({
            ...day,
            exercises: [...day.exercises, createExerciseFromLibrary(exercise)],
          }))
        }}
        dayName={activeDay?.name.trim() || "this day"}
        inDay={activeDay?.exercises.map((item) => item.libraryExerciseId) ?? []}
      />

      <ExerciseEditDialog
        open={Boolean(editingExercise)}
        onOpenChange={(open) => {
          if (!open) setEditingExercise(null)
        }}
        exercise={editingExercise}
        onSave={(exercise) => {
          if (!activeDay) return
          updateDay(activeDay.id, (day) => ({
            ...day,
            exercises: day.exercises.map((item) =>
              item.id === exercise.id ? exercise : item
            ),
          }))
          toast.success(`Updated ${exercise.name}`)
        }}
      />

      <Dialog
        open={confirmation !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmation(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{confirmation?.title}</DialogTitle>
            <DialogDescription>
              This removes the exercises in{" "}
              {confirmation?.lost
                .map((day) => `${day.name} (${plural(day.exercises.length, "exercise")})`)
                .join(", ")}
              .
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmation(null)}>
              Keep them
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                confirmation?.confirm()
                setConfirmation(null)
              }}
            >
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
