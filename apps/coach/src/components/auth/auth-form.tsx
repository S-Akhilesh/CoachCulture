"use client"

import { useActionState, useEffect, useRef } from "react"

import { Button } from "@formfit/ui/button"
import { Input } from "@formfit/ui/input"
import { Label } from "@formfit/ui/label"

import type { AuthActionState } from "@/lib/auth-actions"
import { OPEN_SECONDS_FIELD, TRAP_FIELD } from "@/lib/signup-guard"

type Field = {
  name: string
  label: string
  type?: string
  autoComplete?: string
  placeholder?: string
  required?: boolean
}

export function AuthForm({
  action,
  fields,
  submitLabel,
  footer,
  initialState = {},
  stopBots = false,
}: {
  action: (
    prev: AuthActionState,
    formData: FormData
  ) => Promise<AuthActionState>
  fields: Field[]
  submitLabel: string
  footer?: React.ReactNode
  initialState?: AuthActionState
  /** Sends what `checkForBot` looks at. */
  stopBots?: boolean
}) {
  const [state, formAction, pending] = useActionState(action, initialState)
  const openedAt = useRef<number | null>(null)
  useEffect(() => {
    openedAt.current = performance.now()
  }, [])

  function submit(formData: FormData) {
    if (openedAt.current !== null) {
      formData.set(OPEN_SECONDS_FIELD, String((performance.now() - openedAt.current) / 1000))
    }
    formAction(formData)
  }

  return (
    <form action={stopBots ? submit : formAction} className="relative space-y-4">
      {stopBots ? (
        <div aria-hidden className="sr-only">
          <label htmlFor={TRAP_FIELD}>Leave this empty</label>
          <input id={TRAP_FIELD} name={TRAP_FIELD} type="text" tabIndex={-1} autoComplete="off" />
        </div>
      ) : null}
      {fields.map((field) => (
        <div key={field.name} className="space-y-1.5">
          <Label htmlFor={field.name}>{field.label}</Label>
          <Input
            id={field.name}
            name={field.name}
            type={field.type ?? "text"}
            autoComplete={field.autoComplete}
            placeholder={field.placeholder}
            required={field.required ?? true}
            disabled={pending}
            className="h-10"
          />
        </div>
      ))}

      {state.error ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}

      {state.success ? (
        <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm text-primary">
          {state.success}
        </p>
      ) : null}

      <Button type="submit" className="h-10 w-full" disabled={pending}>
        {pending ? "Please wait…" : submitLabel}
      </Button>

      {footer ? <div className="pt-1 text-sm text-muted-foreground">{footer}</div> : null}
    </form>
  )
}
