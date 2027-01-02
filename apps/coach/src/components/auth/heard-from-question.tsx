"use client"

import { useState, useTransition } from "react"

import { HEARD_FROM, HEARD_FROM_DETAIL_MAX, type HeardFrom } from "@formfit/shared/heard-from"
import { Button } from "@formfit/ui/button"
import { Input } from "@formfit/ui/input"

import { saveHeardFrom } from "@/lib/heard-from-actions"

const OPTIONS = Object.entries(HEARD_FROM) as [HeardFrom, string][]

/** Asked once, while a new coach waits. One tap answers it. */
export function HeardFromQuestion() {
  const [typing, setTyping] = useState(false)
  const [detail, setDetail] = useState("")
  const [result, setResult] = useState<"saved" | "failed" | null>(null)
  const [pending, startTransition] = useTransition()

  function save(source: HeardFrom) {
    startTransition(async () => {
      try {
        setResult((await saveHeardFrom(source, detail)).ok ? "saved" : "failed")
      } catch {
        setResult("failed")
      }
    })
  }

  if (result === "saved") {
    return (
      <p role="status" className="text-center text-sm font-medium text-primary">
        Thanks, that helps us a lot.
      </p>
    )
  }

  return (
    <section aria-labelledby="heard-from">
      <h2 id="heard-from" className="text-center font-semibold">
        How did you hear about us?
      </h2>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {OPTIONS.map(([value, label]) => (
          <Button
            key={value}
            variant="outline"
            className="h-11"
            disabled={pending}
            aria-expanded={value === "other" ? typing : undefined}
            onClick={() => (value === "other" ? setTyping(true) : save(value))}
          >
            {label}
          </Button>
        ))}
      </div>
      {typing ? (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            save("other")
          }}
        >
          <Input
            autoFocus
            aria-label="Where did you hear about us?"
            placeholder="Where was it?"
            value={detail}
            onChange={(event) => setDetail(event.target.value)}
            maxLength={HEARD_FROM_DETAIL_MAX}
            disabled={pending}
            className="h-11"
          />
          <Button type="submit" className="h-11 px-5" disabled={pending}>
            Send
          </Button>
        </form>
      ) : null}
      {result === "failed" ? (
        <p role="alert" className="mt-2 text-center text-sm text-destructive">
          That didn&apos;t save. Try again.
        </p>
      ) : null}
    </section>
  )
}
