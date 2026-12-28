"use client"

import { useMemo, useState } from "react"
import { Pencil, Plus, Search } from "lucide-react"

import { Button } from "@formfit/ui/button"
import { Input } from "@formfit/ui/input"
import { Label } from "@formfit/ui/label"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@formfit/ui/sheet"
import {
  type FoodLibraryItem,
  scaleNutrition,
} from "@formfit/shared/diet-plans-data"
import type { FoodLibraryEntry } from "@formfit/shared/coach/libraries"
import { describeMicronutrients } from "@formfit/shared/library-items"

import { CustomFoodForm } from "@/components/diet-plans/custom-food-form"
import { LibraryStatus } from "@/components/library-status"
import { useLibrary } from "@/lib/use-library"

type FoodLibrarySheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (food: FoodLibraryItem, quantity: number) => void
}

export function FoodLibrarySheet({
  open,
  onOpenChange,
  onSelect,
}: FoodLibrarySheetProps) {
  const [search, setSearch] = useState("")
  const [selectedFood, setSelectedFood] = useState<FoodLibraryEntry | null>(
    null
  )
  const [quantity, setQuantity] = useState(1)
  const [form, setForm] = useState<{ item: FoodLibraryEntry | null } | null>(null)
  const { items, isLoading, error, retry, refresh } = useLibrary<FoodLibraryEntry>(
    "/api/library/foods",
    open
  )

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return items

    return items.filter(
      (food) =>
        food.name.toLowerCase().includes(query) ||
        food.servingSize.toLowerCase().includes(query)
    )
  }, [items, search])

  const preview = selectedFood
    ? scaleNutrition(
        {
          calories: selectedFood.calories,
          protein: selectedFood.protein,
          carbs: selectedFood.carbs,
          fat: selectedFood.fat,
        },
        quantity
      )
    : null

  const previewMicros = selectedFood
    ? describeMicronutrients(selectedFood.micronutrients, quantity)
    : ""

  function reset() {
    setSearch("")
    setSelectedFood(null)
    setQuantity(1)
    setForm(null)
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) reset()
      }}
    >
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader className="border-b border-border">
          <SheetTitle>Food library</SheetTitle>
          <SheetDescription>
            Choose a food and adjust the serving quantity before adding it.
          </SheetDescription>
        </SheetHeader>

        {form ? (
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
            <CustomFoodForm
              food={form.item}
              initialName={search.trim()}
              onCancel={() => setForm(null)}
              onSaved={(name) => {
                refresh()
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
                placeholder="Search foods..."
                className="h-9 bg-muted/40 pl-8"
              />
            </div>

            {selectedFood ? null : (
              <Button
                variant="outline"
                className="w-full"
                onClick={() => setForm({ item: null })}
              >
                <Plus />
                Add custom food
              </Button>
            )}

            {selectedFood ? (
              <div className="space-y-3 rounded-lg border border-border p-3">
                <div>
                  <p className="text-sm font-medium">{selectedFood.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Per serving: {selectedFood.servingSize}
                  </p>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="quantity">Quantity (servings)</Label>
                  <Input
                    id="quantity"
                    type="number"
                    min={0.25}
                    step={0.25}
                    value={quantity}
                    onChange={(event) =>
                      setQuantity(Math.max(0.25, Number(event.target.value) || 0.25))
                    }
                  />
                </div>
                {preview ? (
                  <p className="text-xs text-muted-foreground">
                    {preview.calories} kcal · P {preview.protein}g · C{" "}
                    {preview.carbs}g · F {preview.fat}g
                  </p>
                ) : null}
                {previewMicros ? (
                  <p className="text-xs text-muted-foreground">{previewMicros}</p>
                ) : null}
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={() => setSelectedFood(null)}
                  >
                    Back
                  </Button>
                  <Button
                    className="flex-1"
                    onClick={() => {
                      onSelect(selectedFood, quantity)
                      onOpenChange(false)
                      reset()
                    }}
                  >
                    Add food
                  </Button>
                </div>
              </div>
            ) : (
              <div className="max-h-[calc(100svh-15rem)] space-y-2 overflow-y-auto pr-1">
                <LibraryStatus
                  isLoading={isLoading}
                  error={error}
                  onRetry={retry}
                  label="foods"
                />

                {filtered.map((food) => (
                  <div
                    key={food.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {food.name}
                        {food.source === "mine" ? (
                          <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-[0.7rem] font-normal text-primary">
                            Yours
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {food.servingSize}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {food.calories} kcal · P {food.protein}g · C {food.carbs}
                        g · F {food.fat}g
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {food.source === "mine" ? (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Edit ${food.name}`}
                          onClick={() => setForm({ item: food })}
                        >
                          <Pencil />
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedFood(food)
                          setQuantity(1)
                        }}
                      >
                        Select
                      </Button>
                    </div>
                  </div>
                ))}

                {!isLoading && !error && filtered.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
                    No foods match your search.
                  </div>
                ) : null}
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
