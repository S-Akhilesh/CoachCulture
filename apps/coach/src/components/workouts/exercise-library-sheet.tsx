"use client"

import { useMemo, useState } from "react"
import { Pencil, Plus } from "lucide-react"

import { Button } from "@formfit/ui/button"
import type { ExerciseLibraryItem } from "@formfit/shared/workouts-data"
import type { ExerciseLibraryEntry } from "@formfit/shared/coach/libraries"

import { AddedMark, LibraryPicker } from "@/components/library-picker"
import { LibraryStatus } from "@/components/library-status"
import { CustomExerciseForm } from "@/components/workouts/custom-exercise-form"
import { ExerciseVideoButton } from "@/components/workouts/exercise-video-button"
import { useLibrary } from "@/lib/use-library"

type ExerciseLibrarySheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (exercise: ExerciseLibraryItem) => void
  dayName: string
  /** Library ids of the exercises already in the day. */
  inDay: string[]
}

export function ExerciseLibrarySheet({
  open,
  onOpenChange,
  onSelect,
  dayName,
  inDay,
}: ExerciseLibrarySheetProps) {
  const [search, setSearch] = useState("")
  const [group, setGroup] = useState<string>("All")
  const [added, setAdded] = useState(0)
  const [form, setForm] = useState<{ item: ExerciseLibraryEntry | null } | null>(null)
  const { items, isLoading, error, retry, refresh } = useLibrary<ExerciseLibraryEntry>(
    "/api/library/exercises",
    open
  )

  const groups = useMemo(
    () => ["All", ...Array.from(new Set(items.map((item) => item.muscleGroup)))],
    [items]
  )

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()

    return items.filter((exercise) => {
      if (group !== "All" && exercise.muscleGroup !== group) return false
      if (!query) return true
      return (
        exercise.name.toLowerCase().includes(query) ||
        exercise.muscleGroup.toLowerCase().includes(query) ||
        exercise.equipment.toLowerCase().includes(query)
      )
    })
  }, [items, search, group])

  return (
    <LibraryPicker
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) {
          setSearch("")
          setGroup("All")
          setForm(null)
          setAdded(0)
        }
      }}
      title="Exercise library"
      description="Add as many exercises as you need."
      search={search}
      onSearch={setSearch}
      placeholder="Search exercises..."
      added={added}
      target={dayName}
      detail={form !== null}
    >
      {form ? (
          <CustomExerciseForm
            exercise={form.item}
            initialName={search.trim()}
            categories={groups.slice(1)}
            onCancel={() => setForm(null)}
            onSaved={(name) => {
              refresh()
              setGroup("All")
              setSearch(name)
              setForm(null)
            }}
            onDeleted={() => {
              refresh()
              setSearch("")
              setForm(null)
            }}
          />
      ) : (
        <>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => setForm({ item: null })}
          >
            <Plus />
            Add custom exercise
          </Button>

          {groups.length > 1 ? (
            <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:flex-wrap" role="group" aria-label="Category">
              {groups.map((name) => (
                <Button
                  key={name}
                  size="sm"
                  variant={group === name ? "default" : "outline"}
                  className="shrink-0"
                  aria-pressed={group === name}
                  onClick={() => setGroup(name)}
                >
                  {name}
                </Button>
              ))}
            </div>
          ) : null}

          <LibraryStatus
            isLoading={isLoading}
            error={error}
            onRetry={retry}
            label="exercises"
          />

          <div className="space-y-2">
            {filtered.map((exercise) => (
              <div
                key={exercise.id}
                className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {exercise.name}
                    {exercise.source === "mine" ? (
                      <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-[0.7rem] font-normal text-primary">
                        Yours
                      </span>
                    ) : null}
                    <AddedMark count={inDay.filter((id) => id === exercise.id).length} />
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {exercise.muscleGroup} · {exercise.equipment}
                  </p>
                  <div className="mt-1.5">
                    <ExerciseVideoButton
                      exerciseId={exercise.id}
                      name={exercise.name}
                      video={exercise.video}
                      onSaved={refresh}
                    />
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  {exercise.source === "mine" ? (
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Edit ${exercise.name}`}
                      onClick={() => setForm({ item: exercise })}
                    >
                      <Pencil />
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      onSelect(exercise)
                      setAdded((count) => count + 1)
                    }}
                  >
                    {inDay.includes(exercise.id) ? "Add again" : "Add"}
                  </Button>
                </div>
              </div>
            ))}

            {!isLoading && !error && filtered.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
                No exercises match your search.
              </div>
            ) : null}
          </div>
        </>
      )}
    </LibraryPicker>
  )
}
