"use client"

import { useEffect } from "react"

import { reportBrowserError } from "@formfit/shared/monitoring/browser"

/** Shown when the whole app fails to load, so it can't rely on app styles. */
export default function GlobalError({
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
    <html lang="en">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          display: "grid",
          placeContent: "center",
          gap: 12,
          minHeight: "100vh",
          margin: 0,
          padding: 24,
          textAlign: "center",
        }}
      >
        <title>Something went wrong</title>
        <h1 style={{ fontSize: 20, margin: 0 }}>Something went wrong</h1>
        <p style={{ margin: 0 }}>Check your connection and try again.</p>
        <button type="button" onClick={() => retry()} style={{ padding: "8px 16px" }}>
          Try again
        </button>
      </body>
    </html>
  )
}
