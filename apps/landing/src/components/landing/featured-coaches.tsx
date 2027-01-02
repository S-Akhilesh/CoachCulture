import { Archivo } from "next/font/google"
import Link from "next/link"
import { connection } from "next/server"
import { ArrowRight, ArrowUpRight } from "lucide-react"
import { cn } from "cn"

import { type FeaturedCoach, TRAINING_LABELS } from "@formfit/shared/portfolio"

import { getCoachAppUrl } from "@/lib/app-urls"

// The same wide, heavy letters as the coaches' own pages.
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], preload: false })
const display = cn(archivo.className, "font-extrabold tracking-tight [font-stretch:115%]")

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

/**
 * Coaches an admin chose to show. Nothing at all when there are none.
 *
 * Phones swipe through them. Wider screens get rows of three, and an invitation
 * to join takes up whatever is left of the last row.
 */
export async function FeaturedCoaches({ signupUrl }: { signupUrl: string }) {
  await connection()
  const coaches = await loadCoaches()
  if (coaches.length === 0) return null

  const alone = coaches.length === 1
  const left = alone ? 1 : (3 - (coaches.length % 3)) % 3

  return (
    <section aria-labelledby="coaches" className="border-t border-border bg-accent/60 py-16 md:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <h2 id="coaches" className={cn(display, "text-4xl text-balance sm:text-5xl")}>
          Meet our coaches
        </h2>
        <p className="mt-3 text-muted-foreground text-pretty">
          Each one has their own page. Tap a coach to see how they train.
        </p>
      </div>
      <ul className="mx-auto mt-8 flex max-w-6xl snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:scroll-px-6 sm:px-6 md:grid md:grid-cols-3 md:gap-5 md:overflow-visible md:pb-0 lg:px-8">
        {coaches.map((coach) => (
          <li
            key={coach.username}
            className={cn("h-[27rem] w-[78%] shrink-0 snap-start sm:w-80 md:w-auto", alone && "md:col-span-2")}
          >
            <CoachCard coach={coach} />
          </li>
        ))}
        {left > 0 ? (
          <li
            className={cn(
              "h-[27rem] w-[78%] shrink-0 snap-start sm:w-80 md:w-auto",
              left === 2 && "md:col-span-2"
            )}
          >
            <JoinCard signupUrl={signupUrl} />
          </li>
        ) : null}
      </ul>
    </section>
  )
}

const card =
  "group relative flex h-full flex-col justify-end overflow-hidden rounded-3xl p-5 outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 sm:p-6"
const corner =
  "absolute right-4 top-4 flex size-10 items-center justify-center rounded-full transition-transform duration-300 group-hover:rotate-45 motion-reduce:transform-none"

function CoachCard({ coach }: { coach: FeaturedCoach }) {
  const facts = [
    coach.city,
    coach.training && TRAINING_LABELS[coach.training],
    coach.yearsExperience &&
      `${coach.yearsExperience}\u00a0${coach.yearsExperience === 1 ? "year" : "years"}`,
  ]
    .filter(Boolean)
    .join(" · ")

  return (
    <Link
      href={`/${coach.username}`}
      prefetch={false}
      className={cn(card, "bg-primary text-white")}
    >
      {coach.photo ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- already sized on upload */}
          <img
            src={coach.photo}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transform-none"
          />
          {/* Keeps the words readable on any photo. */}
          <span
            className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/60 via-45% to-transparent to-80%"
            aria-hidden
          />
        </>
      ) : (
        <span
          className={cn(
            display,
            "absolute -right-4 -top-10 text-[17rem] leading-none text-white/15 select-none"
          )}
          aria-hidden
        >
          {[...coach.name][0]}
        </span>
      )}
      <span className={cn(corner, "bg-white text-primary")} aria-hidden>
        <ArrowUpRight className="size-5" />
      </span>

      <div className="relative min-w-0">
        <h3 className={cn(display, "line-clamp-2 text-2xl leading-tight break-words sm:text-[1.75rem]")}>
          {coach.name}
        </h3>
        <p className="mt-1.5 line-clamp-2 text-[0.9375rem] text-white/90 break-words">
          {coach.headline}
        </p>
        {coach.specialities.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {coach.specialities.map((speciality) => (
              <li
                key={speciality}
                className="max-w-full truncate rounded-full border border-white/35 px-2.5 py-1 text-xs font-medium"
              >
                {speciality}
              </li>
            ))}
          </ul>
        ) : null}
        {facts ? <p className="mt-3 text-sm text-white/80 break-words">{facts}</p> : null}
      </div>
    </Link>
  )
}

function JoinCard({ signupUrl }: { signupUrl: string }) {
  return (
    <a
      href={signupUrl}
      className={cn(card, "border-2 border-dashed border-primary/35 transition-colors hover:border-primary")}
    >
      <h3 className={cn(display, "text-2xl leading-tight text-balance sm:text-[1.75rem]")}>
        Your page could be here
      </h3>
      <p className="mt-1.5 max-w-sm text-[0.9375rem] text-muted-foreground text-pretty">
        Coaches get a page to share with photos, services and prices.
      </p>
      <span className="mt-4 flex items-center gap-1.5 font-semibold text-primary">
        Create yours
        <ArrowRight
          className="size-4 transition-transform group-hover:translate-x-1 motion-reduce:transform-none"
          aria-hidden
        />
      </span>
    </a>
  )
}
