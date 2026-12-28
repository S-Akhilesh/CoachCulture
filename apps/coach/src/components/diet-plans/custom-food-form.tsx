"use client"

import { useState } from "react"

import type { FoodLibraryEntry } from "@formfit/shared/coach/libraries"
import {
  LIBRARY_LIMITS,
  MICRONUTRIENTS,
  type Micronutrients,
  SERVING_UNITS,
} from "@formfit/shared/library-items"

import { LibraryField, LibraryForm } from "@/components/library-form"
import { deleteCustomItem, saveCustomFood } from "@/lib/library-actions"

const MACROS = [
  { key: "calories", label: "Calories (kcal)", max: LIBRARY_LIMITS.maxCalories },
  { key: "protein", label: "Protein (g)", max: LIBRARY_LIMITS.maxMacro },
  { key: "carbs", label: "Carbs (g)", max: LIBRARY_LIMITS.maxMacro },
  { key: "fat", label: "Fat (g)", max: LIBRARY_LIMITS.maxMacro },
] as const

export function CustomFoodForm({
  food,
  initialName,
  onSaved,
  onDeleted,
  onCancel,
}: {
  /** The coach's food to change; null adds one. */
  food: FoodLibraryEntry | null
  initialName: string
  onSaved: (name: string) => void
  onDeleted: () => void
  onCancel: () => void
}) {
  const [name, setName] = useState(food?.name ?? initialName)
  const [amount, setAmount] = useState(String(food?.servingAmount ?? 100))
  const [unit, setUnit] = useState(food?.servingUnit ?? "g")
  const [macros, setMacros] = useState({
    calories: food ? String(food.calories) : "",
    protein: food ? String(food.protein) : "",
    carbs: food ? String(food.carbs) : "",
    fat: food ? String(food.fat) : "",
  })
  const [micros, setMicros] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(food?.micronutrients ?? {}).map(([key, value]) => [key, String(value)])
    )
  )

  const save = () => {
    const micronutrients: Micronutrients = {}
    for (const { key } of MICRONUTRIENTS) {
      if (micros[key]?.trim()) micronutrients[key] = Number(micros[key])
    }
    return saveCustomFood(food?.id ?? null, {
      name,
      servingAmount: Number(amount),
      servingUnit: unit,
      calories: Number(macros.calories),
      protein: Number(macros.protein),
      carbs: Number(macros.carbs),
      fat: Number(macros.fat),
      micronutrients,
    })
  }

  return (
    <LibraryForm
      kind="food"
      title={food ? "Edit food" : "Add custom food"}
      isEditing={food !== null}
      onSave={save}
      onDelete={() => deleteCustomItem("food", food?.id ?? "")}
      onSaved={() => onSaved(name.trim())}
      onDeleted={onDeleted}
      onCancel={onCancel}
    >
      <LibraryField
        id="custom-food-name"
        label="Food name"
        value={name}
        onChange={setName}
        required
        maxLength={LIBRARY_LIMITS.name}
      />
      <div className="grid grid-cols-2 gap-3">
        <LibraryField
          id="custom-food-amount"
          label="Serving size"
          number
          required
          max={LIBRARY_LIMITS.maxServing}
          value={amount}
          onChange={setAmount}
        />
        <LibraryField
          id="custom-food-unit"
          label="Unit"
          options={SERVING_UNITS}
          required
          maxLength={LIBRARY_LIMITS.label}
          value={unit}
          onChange={setUnit}
        />
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Macros per serving</legend>
        <div className="grid grid-cols-2 gap-3">
          {MACROS.map(({ key, label, max }) => (
            <LibraryField
              key={key}
              id={`custom-food-${key}`}
              label={label}
              number
              required
              max={max}
              value={macros[key]}
              onChange={(value) => setMacros((current) => ({ ...current, [key]: value }))}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Micros per serving (optional)</legend>
        <p className="text-xs text-muted-foreground">Leave blank anything you don&apos;t know.</p>
        <div className="grid grid-cols-2 gap-3">
          {MICRONUTRIENTS.map(({ key, label, unit: microUnit }) => (
            <LibraryField
              key={key}
              id={`custom-food-${key}`}
              label={`${label} (${microUnit})`}
              number
              max={LIBRARY_LIMITS.maxMicro}
              value={micros[key] ?? ""}
              onChange={(value) => setMicros((current) => ({ ...current, [key]: value }))}
            />
          ))}
        </div>
      </fieldset>
    </LibraryForm>
  )
}
