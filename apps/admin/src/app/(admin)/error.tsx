"use client"

import { useEffect } from "react"

import { reportBrowserError } from "@formfit/shared/monitoring/browser"
import { Button } from "@formfit/ui/button"

export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
    reportBrowserError(error)
  }, [error])

  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-16 text-center">
      <p className="text-sm font-medium">Couldn&apos;t load this page</p>
      <p className="text-sm text-muted-foreground">Check your connection and try again.</p>
      <Button size="sm" variant="outline" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  )
}
