"use client"

import { Button } from "@formfit/ui/button"

import type { AutosaveStatus } from "@/lib/use-autosave"

const LABELS = { idle: "", saving: "Saving…", saved: "Saved" }

export function SaveStatus({
  status,
  error,
  onRetry,
}: {
  status: AutosaveStatus
  error: string
  onRetry: () => void
}) {
  if (status === "error") {
    return (
      <div
        role="alert"
        className="flex items-center justify-between gap-3 text-sm text-destructive"
      >
        <span>{error}</span>
        <Button size="sm" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      </div>
    )
  }
  return (
    <p role="status" className="min-h-4 text-xs text-muted-foreground">
      {LABELS[status]}
    </p>
  )
}
