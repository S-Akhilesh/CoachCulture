"use client"

import { useState, useTransition } from "react"
import { CheckCircle2 } from "lucide-react"
import { toast } from "sonner"

import {
  CHECK_IN_QUESTIONS,
  type CheckIn,
  type CheckInRatings,
  MAX_CHECK_IN_NOTES,
  RATINGS,
  checkInProblem,
  weekLabel,
} from "@formfit/shared/check-ins"
import { Button } from "@formfit/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@formfit/ui/card"
import { CheckInAnswers } from "@formfit/ui/check-in-answers"
import { Input } from "@formfit/ui/input"
import { Label } from "@formfit/ui/label"
import { Textarea } from "@formfit/ui/textarea"

import { saveMyCheckIn } from "@/lib/check-in-actions"

/** This week's check-in, and the ones before it. */
export function CheckInView({ week, checkIns }: { week: string; checkIns: CheckIn[] }) {
  const current = checkIns.find((checkIn) => checkIn.week === week)
  const earlier = checkIns.filter((checkIn) => checkIn.week !== week)
  const [editing, setEditing] = useState(false)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-medium tracking-tight">Weekly check-in</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your week ending {weekLabel(week)}. Only you and your coach see it in the app.
        </p>
      </div>

      {current && !editing ? (
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-primary" />
              {current.seen ? "Your coach has seen this" : "Sent to your coach"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <CheckInAnswers checkIn={current} />
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              Change answers
            </Button>
          </CardContent>
        </Card>
      ) : (
        <CheckInForm week={week} current={current} onSaved={() => setEditing(false)} />
      )}

      {earlier.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-base font-medium">Earlier check-ins</h2>
          <ul className="space-y-3">
            {earlier.map((checkIn) => (
              <li key={checkIn.week} className="space-y-3 rounded-xl border border-border bg-card p-4">
                <h3 className="text-sm font-medium">Week ending {weekLabel(checkIn.week)}</h3>
                <CheckInAnswers checkIn={checkIn} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

function CheckInForm({
  week,
  current,
  onSaved,
}: {
  week: string
  current: CheckIn | undefined
  onSaved: () => void
}) {
  const [ratings, setRatings] = useState<Partial<CheckInRatings>>(current?.ratings ?? {})
  const [notes, setNotes] = useState(current?.notes ?? "")
  const [weight, setWeight] = useState(current?.weight?.toString() ?? "")
  const [saving, startSaving] = useTransition()

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const answers = {
      week,
      ratings: ratings as CheckInRatings,
      notes: notes.trim(),
      weight: weight.trim() ? Math.round(Number(weight) * 100) / 100 : null,
    }
    const problem = checkInProblem(answers)
    if (problem) {
      toast.error(problem)
      return
    }
    startSaving(async () => {
      const result = await saveMyCheckIn(answers).catch(() => ({
        ok: false as const,
        error: "Couldn't save. Check your connection and try again.",
      }))
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success("Sent to your coach")
      onSaved()
    })
  }

  return (
    <form onSubmit={submit} className="space-y-6 rounded-xl border border-border bg-card p-4 sm:p-6">
      {CHECK_IN_QUESTIONS.map(({ key, question }) => (
        <fieldset key={key}>
          <legend className="text-sm font-medium">{question}</legend>
          <div className="mt-2 grid grid-cols-5 gap-1.5">
            {RATINGS.map((label, index) => (
              <label
                key={label}
                className="flex cursor-pointer flex-col items-center gap-0.5 rounded-lg border border-border px-1 py-2 text-center has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
              >
                <input
                  type="radio"
                  name={key}
                  className="sr-only"
                  checked={ratings[key] === index + 1}
                  onChange={() => setRatings((all) => ({ ...all, [key]: index + 1 }))}
                />
                <span aria-hidden className="text-base font-semibold tabular-nums">
                  {index + 1}
                </span>
                <span className="text-[11px] leading-tight">{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      <div className="space-y-2">
        <Label htmlFor="check-in-weight">Weight in kg (optional)</Label>
        <Input
          id="check-in-weight"
          type="number"
          inputMode="decimal"
          step="any"
          min="0"
          value={weight}
          onChange={(event) => setWeight(event.target.value)}
          className="max-w-40"
        />
        <p className="text-xs text-muted-foreground">It also shows on your Progress page.</p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="check-in-notes">Anything your coach should know? (optional)</Label>
        <Textarea
          id="check-in-notes"
          rows={3}
          maxLength={MAX_CHECK_IN_NOTES}
          placeholder="What went well, what was hard, any pain or travel"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
      </div>

      <Button type="submit" className="w-full sm:w-auto" disabled={saving}>
        {saving ? "Sending…" : "Send to my coach"}
      </Button>
    </form>
  )
}
