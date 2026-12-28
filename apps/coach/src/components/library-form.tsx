"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"

import { Button } from "@formfit/ui/button"
import { Input } from "@formfit/ui/input"
import { Label } from "@formfit/ui/label"

import type { PlanActionResult } from "@/lib/plan-action-utils"

const OFFLINE = {
  ok: false as const,
  error: "Couldn't save. Check your connection and try again.",
}

/** The frame around the custom exercise and food forms in the pickers. */
export function LibraryForm({
  title,
  kind,
  isEditing,
  onSave,
  onDelete,
  onSaved,
  onDeleted,
  onCancel,
  children,
}: {
  title: string
  kind: "exercise" | "food"
  isEditing: boolean
  onSave: () => Promise<PlanActionResult>
  onDelete: () => Promise<PlanActionResult>
  onSaved: () => void
  onDeleted: () => void
  onCancel: () => void
  children: React.ReactNode
}) {
  const [pending, startTransition] = useTransition()
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = (
    action: () => Promise<PlanActionResult>,
    message: string,
    done: () => void
  ) =>
    startTransition(async () => {
      setError(null)
      const result = await action().catch(() => OFFLINE)
      if (!result.ok) {
        setError(result.error)
        setConfirming(false)
        return
      }
      toast.success(message)
      done()
    })

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        event.stopPropagation()
        run(onSave, isEditing ? "Changes saved" : "Added to your library", onSaved)
      }}
    >
      <div>
        <h3 className="text-sm font-medium">{title}</h3>
        <p className="text-xs text-muted-foreground">
          {isEditing
            ? `Changes also show in plans and client history that use this ${kind}.`
            : `Only you and your clients can see your custom ${kind}s.`}
        </p>
      </div>

      {children}

      {error ? (
        <p
          role="alert"
          className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}

      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          disabled={pending}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button type="submit" className="flex-1" disabled={pending}>
          {pending ? "Saving…" : isEditing ? "Save changes" : `Add ${kind}`}
        </Button>
      </div>

      {isEditing ? (
        <Button
          type="button"
          variant={confirming ? "destructive" : "ghost"}
          className="w-full"
          disabled={pending}
          onClick={() => {
            if (confirming) run(onDelete, "Deleted from your library", onDeleted)
            else setConfirming(true)
          }}
        >
          {confirming ? "Yes, delete it" : `Delete ${kind}`}
        </Button>
      ) : null}
    </form>
  )
}

/** A labelled input; `options` are suggestions, and anything else can be typed. */
export function LibraryField({
  id,
  label,
  value,
  onChange,
  options,
  number = false,
  ...props
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  options?: string[]
  number?: boolean
} & Omit<React.ComponentProps<typeof Input>, "id" | "value" | "onChange">) {
  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        list={options ? `${id}-options` : undefined}
        autoComplete="off"
        {...(number
          ? { type: "number", inputMode: "decimal" as const, min: 0, step: "any" }
          : {})}
        {...props}
      />
      {options ? (
        <datalist id={`${id}-options`}>
          {options.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      ) : null}
    </div>
  )
}
