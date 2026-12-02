"use client"

import { Button } from "@formfit/ui/button"

/** Loading and error states shared by the exercise and food pickers. */
export function LibraryStatus({
  isLoading,
  error,
  onRetry,
  label,
}: {
  isLoading: boolean
  error: string | null
  onRetry: () => void
  label: string
}) {
  if (isLoading) {
    return (
      <div className="space-y-2" aria-busy="true" aria-label={`Loading ${label}`}>
        {[0, 1, 2, 3, 4].map((key) => (
          <div key={key} className="h-14 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm"
      >
        <p className="text-muted-foreground">{error}</p>
        <Button size="sm" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      </div>
    )
  }

  return null
}
