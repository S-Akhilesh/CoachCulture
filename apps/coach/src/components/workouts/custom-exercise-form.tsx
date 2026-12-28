"use client"

import { useState } from "react"

import type { ExerciseLibraryEntry } from "@formfit/shared/coach/libraries"
import {
  EQUIPMENT,
  EXERCISE_CATEGORIES,
  LIBRARY_LIMITS,
} from "@formfit/shared/library-items"

import { LibraryField, LibraryForm } from "@/components/library-form"
import { deleteCustomItem, saveCustomExercise } from "@/lib/library-actions"

export function CustomExerciseForm({
  exercise,
  initialName,
  categories,
  onSaved,
  onDeleted,
  onCancel,
}: {
  /** The coach's exercise to change; null adds one. */
  exercise: ExerciseLibraryEntry | null
  initialName: string
  /** Categories already in the library, including the coach's own. */
  categories: string[]
  onSaved: (name: string) => void
  onDeleted: () => void
  onCancel: () => void
}) {
  const [name, setName] = useState(exercise?.name ?? initialName)
  const [category, setCategory] = useState(exercise?.muscleGroup ?? "")
  const [equipment, setEquipment] = useState(exercise?.equipment ?? "")

  return (
    <LibraryForm
      kind="exercise"
      title={exercise ? "Edit exercise" : "Add custom exercise"}
      isEditing={exercise !== null}
      onSave={() =>
        saveCustomExercise(exercise?.id ?? null, { name, category, equipment })
      }
      onDelete={() => deleteCustomItem("exercise", exercise?.id ?? "")}
      onSaved={() => onSaved(name.trim())}
      onDeleted={onDeleted}
      onCancel={onCancel}
    >
      <LibraryField
        id="custom-exercise-name"
        label="Exercise name"
        value={name}
        onChange={setName}
        required
        maxLength={LIBRARY_LIMITS.name}
      />
      <LibraryField
        id="custom-exercise-category"
        label="Category"
        value={category}
        onChange={setCategory}
        options={[...new Set([...EXERCISE_CATEGORIES, ...categories])]}
        required
        maxLength={LIBRARY_LIMITS.label}
        placeholder="Choose one or type your own"
      />
      <LibraryField
        id="custom-exercise-equipment"
        label="Equipment (optional)"
        value={equipment}
        onChange={setEquipment}
        options={EQUIPMENT}
        maxLength={LIBRARY_LIMITS.label}
        placeholder="None"
      />
    </LibraryForm>
  )
}
