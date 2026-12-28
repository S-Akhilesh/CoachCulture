"use client"

import { useSyncExternalStore } from "react"

import { todayDateString } from "@formfit/shared/portal-data"

function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, 60_000)
  document.addEventListener("visibilitychange", onChange)
  return () => {
    clearInterval(timer)
    document.removeEventListener("visibilitychange", onChange)
  }
}

/** Today in the viewer's time zone; moves on at midnight if the page stays open. */
export function useToday() {
  return useSyncExternalStore(subscribe, todayDateString, todayDateString)
}
