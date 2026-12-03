"use client"

import { useState } from "react"

import { Button } from "@formfit/ui/button"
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
import { Textarea } from "@formfit/ui/textarea"
import {
  type DietFoodItem,
  DIET_LIMITS,
  getFoodItemNutrition,
} from "@formfit/shared/diet-plans-data"

type FoodEditDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  food: DietFoodItem | null
  onSave: (food: DietFoodItem) => void
}

export function FoodEditDialog({
  open,
  onOpenChange,
  food,
  onSave,
}: FoodEditDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {food ? (
          // Keyed so each food opens with its own values.
          <FoodEditForm
            key={food.id}
            food={food}
            onCancel={() => onOpenChange(false)}
            onSave={(next) => {
              onSave(next)
              onOpenChange(false)
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function FoodEditForm({
  food,
  onCancel,
  onSave,
}: {
  food: DietFoodItem
  onCancel: () => void
  onSave: (food: DietFoodItem) => void
}) {
  const [draft, setDraft] = useState<DietFoodItem>(food)
  const nutrition = getFoodItemNutrition(draft)

  return (
    <>
      <DialogHeader>
        <DialogTitle>Edit food item</DialogTitle>
        <DialogDescription>
          Adjust quantity and notes for {draft.name}.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-4">
        <div className="grid gap-2">
          <Label>Food</Label>
          <Input value={draft.name} disabled />
          <p className="text-xs text-muted-foreground">
            Serving size: {draft.servingSize}
          </p>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="food-quantity">Quantity (servings)</Label>
          <Input
            id="food-quantity"
            type="number"
            min={0.25}
            max={DIET_LIMITS.maxQuantity}
            step={0.25}
            value={draft.quantity}
            onChange={(event) =>
              setDraft({
                ...draft,
                quantity: Math.min(
                  DIET_LIMITS.maxQuantity,
                  Math.max(0.25, Number(event.target.value) || 0.25)
                ),
              })
            }
          />
        </div>

        <p className="text-sm text-muted-foreground">
          {nutrition.calories} kcal · P {nutrition.protein}g · C{" "}
          {nutrition.carbs}g · F {nutrition.fat}g
        </p>

        <div className="grid gap-2">
          <Label htmlFor="food-notes">Notes</Label>
          <Textarea
            id="food-notes"
            value={draft.notes}
            maxLength={DIET_LIMITS.foodNotes}
            onChange={(event) =>
              setDraft({ ...draft, notes: event.target.value })
            }
            placeholder="Preparation notes, substitutions..."
            className="min-h-20"
          />
        </div>
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={() => onSave(draft)}>Save food</Button>
      </DialogFooter>
    </>
  )
}
