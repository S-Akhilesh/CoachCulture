"use client"

import { useId, useState } from "react"
import { cn } from "cn"

type Angle = "front" | "side" | "back"
const ANGLES: { id: Angle; label: string }[] = [
  { id: "front", label: "Front" },
  { id: "side", label: "Side" },
  { id: "back", label: "Back" },
]

/** One day's photos, as full addresses. */
export type PhotoDay = {
  date: string
  label: string
  weight: number | null
  photos: Partial<Record<Angle, string>>
}

const DAY_MS = 24 * 60 * 60 * 1000

function describeGap(from: string, to: string) {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS)
  if (days < 14) return `${days} ${days === 1 ? "day" : "days"} apart`
  return `${Math.round(days / 7)} weeks apart`
}

function Photo({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    <a
      href={src}
      target="_blank"
      rel="noopener noreferrer"
      className="block rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- private, and already sized on upload */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        className={cn("aspect-[3/4] w-full rounded-xl bg-muted object-cover", className)}
      />
    </a>
  )
}

/** Two days side by side, from the same angle. `days` is newest first. */
export function PhotoCompare({ days }: { days: PhotoDay[] }) {
  const [picked, setPicked] = useState<{ angle?: Angle; from?: string; to?: string }>({})

  const withAngle = (angle: Angle) => days.filter((day) => day.photos[angle])
  const angles = ANGLES.filter(({ id }) => withAngle(id).length > 1)
  if (angles.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Comparing starts once there are photos from the same angle on two days.
      </p>
    )
  }

  const angle = angles.find(({ id }) => id === picked.angle) ?? angles[0]
  const choices = withAngle(angle.id)
  // First against latest, unless they picked days that have this angle.
  const from = choices.find((day) => day.date === picked.from) ?? choices[choices.length - 1]
  const to = choices.find((day) => day.date === picked.to) ?? choices[0]
  const [earlier, later] = from.date <= to.date ? [from, to] : [to, from]
  const change =
    earlier.weight != null && later.weight != null
      ? Number((later.weight - earlier.weight).toFixed(1))
      : null

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Angle" className="flex gap-1 rounded-lg bg-muted p-1">
          {angles.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === angle.id}
              onClick={() => setPicked((now) => ({ ...now, angle: id }))}
              className={cn(
                "rounded-md px-3 py-1 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                id === angle.id
                  ? "bg-background shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-sm tabular-nums" role="status">
          {from.date === to.date ? "Pick two different days" : describeGap(earlier.date, later.date)}
          {change != null && from.date !== to.date ? (
            <span className="font-medium">
              {" · "}
              {change > 0 ? "+" : ""}
              {change} kg
            </span>
          ) : null}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <Side
          label="Before"
          day={from}
          choices={choices}
          angle={angle}
          onPick={(date) => setPicked((now) => ({ ...now, from: date }))}
        />
        <Side
          label="After"
          day={to}
          choices={choices}
          angle={angle}
          onPick={(date) => setPicked((now) => ({ ...now, to: date }))}
        />
      </div>
    </div>
  )
}

function Side({
  label,
  day,
  choices,
  angle,
  onPick,
}: {
  label: string
  day: PhotoDay
  choices: PhotoDay[]
  angle: { id: Angle; label: string }
  onPick: (date: string) => void
}) {
  const id = useId()
  return (
    <div className="min-w-0 space-y-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        value={day.date}
        onChange={(event) => onPick(event.target.value)}
        className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {choices.map((choice) => (
          <option key={choice.date} value={choice.date}>
            {choice.label}
          </option>
        ))}
      </select>
      <Photo src={day.photos[angle.id]!} alt={`${label}: ${angle.label}, ${day.label}`} />
      <p className="text-sm text-muted-foreground tabular-nums">
        {day.weight == null ? "No weight logged that week" : `${day.weight} kg`}
      </p>
    </div>
  )
}

/** Every day's photos, newest first. */
export function PhotoHistory({
  days,
  action,
}: {
  days: PhotoDay[]
  action?: (day: PhotoDay) => React.ReactNode
}) {
  return (
    <ul className="space-y-6">
      {days.map((day) => (
        <li key={day.date} className="space-y-2">
          <div className="flex min-h-8 items-center justify-between gap-3">
            <p className="text-sm font-medium">
              {day.label}
              {day.weight == null ? null : (
                <span className="ml-2 font-normal text-muted-foreground tabular-nums">
                  {day.weight} kg
                </span>
              )}
            </p>
            {action?.(day)}
          </div>
          <div className="grid max-w-md grid-cols-3 gap-2 sm:gap-3">
            {ANGLES.map(({ id, label }) => {
              const src = day.photos[id]
              return src ? (
                <figure key={id} className="space-y-1">
                  <Photo src={src} alt={`${label}, ${day.label}`} />
                  <figcaption className="text-xs text-muted-foreground">{label}</figcaption>
                </figure>
              ) : null
            })}
          </div>
        </li>
      ))}
    </ul>
  )
}
