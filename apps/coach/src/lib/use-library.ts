"use client"

import { useCallback, useEffect, useState } from "react"

type LibraryState<T> =
  | { status: "idle" | "loading"; items: T[] }
  | { status: "ready"; items: T[] }
  | { status: "error"; items: T[]; error: string }

// One request per library per page load; every picker shares the result.
const cache = new Map<string, Promise<unknown[]>>()

function load<T>(url: string): Promise<T[]> {
  let pending = cache.get(url)
  if (!pending) {
    pending = fetch(url, { credentials: "same-origin" }).then(async (response) => {
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null
        throw new Error(body?.error ?? "Couldn't load the library.")
      }
      const body = (await response.json()) as { items: unknown[] }
      return body.items
    })
    // Don't keep failures around, so "Try again" makes a fresh request.
    pending.catch(() => cache.delete(url))
    cache.set(url, pending)
  }
  return pending as Promise<T[]>
}

/** Loads a library list from one of the /api/library endpoints once `enabled` is true. */
export function useLibrary<T>(url: string, enabled: boolean) {
  const [state, setState] = useState<LibraryState<T>>({ status: "idle", items: [] })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false

    load<T>(url).then(
      (items) => {
        if (!cancelled) setState({ status: "ready", items })
      },
      (error: unknown) => {
        if (!cancelled) {
          setState({
            status: "error",
            items: [],
            error: error instanceof Error ? error.message : "Couldn't load the library.",
          })
        }
      }
    )

    return () => {
      cancelled = true
    }
  }, [url, enabled, attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  /** After an item was added, changed or deleted. */
  const refresh = useCallback(() => {
    cache.delete(url)
    setAttempt((n) => n + 1)
  }, [url])

  return {
    items: state.items,
    isLoading: enabled && (state.status === "idle" || state.status === "loading"),
    error: state.status === "error" ? state.error : null,
    retry,
    refresh,
  }
}
