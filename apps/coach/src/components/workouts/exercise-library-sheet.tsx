"use client"

import { useMemo, useState } from "react"
import { Pencil, Plus, Search } from "lucide-react"

import { Button } from "@formfit/ui/button"
import { Input } from "@formfit/ui/input"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@formfit/ui/sheet"
import type { ExerciseLibraryItem } from "@formfit/shared/workouts-data"
import type { ExerciseLibraryEntry } from "@formfit/shared/coach/libraries"

import { LibraryStatus } from "@/components/library-status"
import { CustomExerciseForm } from "@/components/workouts/custom-exercise-form"
import { ExerciseVideoButton } from "@/components/workouts/exercise-video-button"
import { useLibrary } from "@/lib/use-library"

type ExerciseLibrarySheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (exercise: ExerciseLibraryItem) => void
}

export function ExerciseLibrarySheet({
  open,
  onOpenChange,
  onSelect,
}: ExerciseLibrarySheetProps) {
  const [search, setSearch] = useState("")
  const [group, setGroup] = useState<string>("All")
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
    <Sheet
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) {
          setSearch("")
          setGroup("All")
          setForm(null)
        }
      }}
    >
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader className="border-b border-border">
          <SheetTitle>Exercise library</SheetTitle>
          <SheetDescription>
            Pick an exercise to add to the selected training day.
          </SheetDescription>
        </SheetHeader>

        {form ? (
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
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
          </div>
        ) : (
          <div className="space-y-4 px-4 pb-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search exercises..."
                className="h-9 bg-muted/40 pl-8"
              />
            </div>

            <Button
              variant="outline"
              className="w-full"
              onClick={() => setForm({ item: null })}
            >
              <Plus />
              Add custom exercise
            </Button>

            {groups.length > 1 ? (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Category">
                {groups.map((name) => (
                  <Button
                    key={name}
                    size="sm"
                    variant={group === name ? "default" : "outline"}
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

            <div className="max-h-[calc(100svh-19rem)] space-y-2 overflow-y-auto pr-1">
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
                        onOpenChange(false)
                        setSearch("")
                      }}
                    >
                      Add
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
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
