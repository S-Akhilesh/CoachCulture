import Link from "next/link"
import { connection } from "next/server"
import { MapPin } from "lucide-react"

import { type FeaturedCoach, TRAINING_LABELS } from "@formfit/shared/portfolio"

import { getCoachAppUrl } from "@/lib/app-urls"

async function loadCoaches(): Promise<FeaturedCoach[]> {
  try {
    // Never stored: a coach who is taken off is gone right away.
    const response = await fetch(`${getCoachAppUrl()}/api/portfolio`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    })
    if (!response.ok) throw new Error(`The coach app answered ${response.status}`)
    return await response.json()
  } catch (error) {
    // The rest of the home page is fine without them.
    console.error("Loading featured coaches failed", error)
    return []
  }
}

/** Coaches an admin chose to show. Nothing at all when there are none. */
export async function FeaturedCoaches() {
  await connection()
  const coaches = await loadCoaches()
  if (coaches.length === 0) return null

  return (
    <section
      aria-labelledby="coaches"
      className="border-t border-border px-4 py-14 sm:px-6 lg:px-8"
    >
      <div className="mx-auto max-w-5xl">
        <h2
          id="coaches"
          className="text-center text-2xl font-semibold tracking-tight sm:text-3xl"
        >
          Meet our coaches
        </h2>
        <ul className="mt-8 flex flex-wrap justify-center gap-3 sm:gap-5">
          {coaches.map((coach) => (
            <li key={coach.username} className="w-[calc(50%-0.375rem)] sm:w-64">
              <CoachCard coach={coach} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function CoachCard({ coach }: { coach: FeaturedCoach }) {
  const place = [coach.city, coach.training && TRAINING_LABELS[coach.training]]
    .filter(Boolean)
    .join(" · ")

  return (
    <Link
      href={`/${coach.username}`}
      prefetch={false}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card outline-none transition-colors hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div className="aspect-[4/5] overflow-hidden bg-primary/10">
        {coach.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- already sized on upload
          <img
            src={coach.photo}
            alt=""
            loading="lazy"
            className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none"
          />
        ) : (
          <span
            className="flex size-full items-center justify-center text-6xl font-semibold text-primary"
            aria-hidden
          >
            {[...coach.name][0]}
          </span>
        )}
      </div>
      <div className="flex grow flex-col p-3 sm:p-4">
        <h3 className="font-semibold break-words">{coach.name}</h3>
        <p className="mt-0.5 line-clamp-3 text-sm text-muted-foreground break-words">
          {coach.headline}
        </p>
        {place ? (
          <p className="mt-auto flex items-start gap-1.5 pt-3 text-xs text-muted-foreground">
            {coach.city ? <MapPin className="mt-px size-3.5 shrink-0" aria-hidden /> : null}
            <span className="min-w-0 break-words">{place}</span>
          </p>
        ) : null}
      </div>
    </Link>
  )
}
