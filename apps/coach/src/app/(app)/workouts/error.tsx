"use client"

import { useEffect } from "react"
import { AlertTriangle } from "lucide-react"

import { reportBrowserError } from "@formfit/shared/monitoring/browser"
import { Button } from "@formfit/ui/button"

export default function WorkoutsError({
  error,
  retry,
}: {
  error: unknown
  retry: () => void
}) {
  useEffect(() => {
    console.error(error)
    reportBrowserError(error)
  }, [error])

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-16 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <AlertTriangle className="size-5" />
      </div>
      <p className="text-sm font-medium">Couldn&apos;t load your workout plans</p>
      <p className="text-sm text-muted-foreground">
        Check your connection and try again. If it keeps happening, contact support.
      </p>
      <Button size="sm" variant="outline" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  )
}
