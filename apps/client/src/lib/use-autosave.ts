"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import type { LogActionResult } from "@/lib/log-action-utils"

export type AutosaveStatus = "idle" | "saving" | "saved" | "error"

const DELAY_MS = 700

/**
 * Saves edits shortly after they're made. Each edit has a key, so typing in one
 * field several times sends only its last value, and only edited fields are
 * sent. A failed save keeps its edits and goes out again with the next one.
 *
 * `save` must be stable between renders.
 */
export function useAutosave<V>(
  save: (changes: Map<string, V>) => Promise<LogActionResult>
) {
  const [status, setStatus] = useState<AutosaveStatus>("idle")
  const [error, setError] = useState("")
  const pending = useRef(new Map<string, V>())
  const running = useRef<Promise<boolean> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  /** Sends everything waiting now. Resolves to false if it couldn't be saved. */
  const flush = useCallback((): Promise<boolean> => {
    clearTimeout(timer.current)
    if (running.current) return running.current
    if (pending.current.size === 0) return Promise.resolve(true)

    const run = async () => {
      setStatus("saving")
      while (pending.current.size > 0) {
        const batch = pending.current
        pending.current = new Map()
        const result = await save(batch).catch(
          (): LogActionResult => ({
            ok: false,
            error: "Couldn't save. Check your connection and try again.",
          })
        )
        if (!result.ok) {
          // Edits made while saving are newer, so they win.
          pending.current = new Map([...batch, ...pending.current])
          setError(result.error)
          setStatus("error")
          return false
        }
      }
      setStatus("saved")
      return true
    }

    running.current = run().finally(() => {
      running.current = null
    })
    return running.current
  }, [save])

  const queue = useCallback(
    (key: string, value: V) => {
      pending.current.set(key, value)
      setStatus("saving")
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, DELAY_MS)
    },
    [flush]
  )

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush()
    }
    const onLeave = (event: BeforeUnloadEvent) => {
      if (pending.current.size > 0 || running.current) event.preventDefault()
    }
    document.addEventListener("visibilitychange", onHide)
    window.addEventListener("beforeunload", onLeave)
    return () => {
      document.removeEventListener("visibilitychange", onHide)
      window.removeEventListener("beforeunload", onLeave)
      void flush()
    }
  }, [flush])

  return { status, error, queue, flush }
}
