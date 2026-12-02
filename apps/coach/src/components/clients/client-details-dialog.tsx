"use client"

import { useState, useTransition } from "react"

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@formfit/ui/select"
import { Textarea } from "@formfit/ui/textarea"
import {
  type Client,
  type ClientDetailsErrors,
  type ClientDetailsValues,
  clientToDetailsValues,
  fitnessGoals,
  validateClientDetails,
} from "@formfit/shared/clients-data"

import { updateClientDetails } from "@/lib/client-actions"

type ClientDetailsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  client: Client | null
}

const NO_GOAL = "__none__"

export function ClientDetailsDialog({
  open,
  onOpenChange,
  client,
}: ClientDetailsDialogProps) {
  const [isPending, setIsPending] = useState(false)

  return (
    <Dialog open={open} onOpenChange={(next) => !isPending && onOpenChange(next)}>
      <DialogContent className="sm:max-w-lg" showCloseButton>
        <DialogHeader>
          <DialogTitle>Edit coaching details</DialogTitle>
          <DialogDescription>
            {client
              ? `${client.fullName} · ${client.email}. Name, email and phone are managed by the client in their own account.`
              : null}
          </DialogDescription>
        </DialogHeader>

        {client ? (
          // Keyed by client so the form starts fresh from server data each time it opens.
          <ClientDetailsForm
            key={client.id}
            client={client}
            onDone={() => onOpenChange(false)}
            onPendingChange={setIsPending}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function ClientDetailsForm({
  client,
  onDone,
  onPendingChange,
}: {
  client: Client
  onDone: () => void
  onPendingChange: (pending: boolean) => void
}) {
  const [values, setValues] = useState<ClientDetailsValues>(() =>
    clientToDetailsValues(client)
  )
  const [errors, setErrors] = useState<ClientDetailsErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function updateField<K extends keyof ClientDetailsValues>(
    key: K,
    value: ClientDetailsValues[K]
  ) {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => {
      if (!current[key]) return current
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleaned = { ...values, notes: values.notes.trim() }
    const nextErrors = validateClientDetails(cleaned)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setFormError(null)
    onPendingChange(true)
    startTransition(async () => {
      const result = await updateClientDetails(client.id, cleaned)
      onPendingChange(false)
      if (result.ok) {
        onDone()
        return
      }
      setFormError(result.error)
      if (result.fieldErrors) setErrors(result.fieldErrors)
    })
  }

  // Keep a goal that isn't in the preset list selectable (e.g. set before presets changed).
  const goalOptions =
    values.fitnessGoal &&
    !(fitnessGoals as readonly string[]).includes(values.fitnessGoal)
      ? [values.fitnessGoal, ...fitnessGoals]
      : [...fitnessGoals]

  return (
          <form onSubmit={handleSubmit} className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="fitnessGoal">Fitness goal</Label>
                <Select
                  value={values.fitnessGoal || NO_GOAL}
                  onValueChange={(value) => {
                    if (value == null) return
                    updateField("fitnessGoal", value === NO_GOAL ? "" : String(value))
                  }}
                >
                  <SelectTrigger id="fitnessGoal" className="w-full">
                    <SelectValue>
                      {values.fitnessGoal || "Not set"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_GOAL}>Not set</SelectItem>
                    {goalOptions.map((goal) => (
                      <SelectItem key={goal} value={goal}>
                        {goal}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.fitnessGoal ? (
                  <p className="text-xs text-destructive">{errors.fitnessGoal}</p>
                ) : null}
              </div>

              <div className="grid gap-2">
                <Label htmlFor="status">Status</Label>
                <Select
                  value={values.status}
                  onValueChange={(value) => {
                    if (value === "active" || value === "inactive") {
                      updateField("status", value)
                    }
                  }}
                >
                  <SelectTrigger id="status" className="w-full">
                    <SelectValue>
                      {values.status === "active" ? "Active" : "Inactive"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {client?.status === "active" && values.status === "inactive" ? (
              <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Marking this client inactive ends their current workout and diet
                assignments. Their history is kept.
              </p>
            ) : null}

            <div className="grid gap-2">
              <Label htmlFor="startDate">Start date</Label>
              <Input
                id="startDate"
                type="date"
                value={values.startDate}
                onChange={(event) => updateField("startDate", event.target.value)}
                aria-invalid={Boolean(errors.startDate)}
              />
              {errors.startDate ? (
                <p className="text-xs text-destructive">{errors.startDate}</p>
              ) : null}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="notes">Private notes</Label>
              <Textarea
                id="notes"
                value={values.notes}
                onChange={(event) => updateField("notes", event.target.value)}
                placeholder="Scheduling preferences, injuries, coaching focus..."
                className="min-h-24"
                aria-invalid={Boolean(errors.notes)}
              />
              {errors.notes ? (
                <p className="text-xs text-destructive">{errors.notes}</p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Only you can see these.
                </p>
              )}
            </div>

            {formError ? (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            ) : null}

            <DialogFooter className="mt-2">
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={onDone}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Saving…" : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
  )
}
