import { Suspense } from "react"
import Link from "next/link"
import {
  ArrowRight,
  Camera,
  Dumbbell,
  IdCard,
  MessageCircle,
  Plus,
  Smartphone,
  Sprout,
  SquarePlay,
  UtensilsCrossed,
  Video,
} from "lucide-react"

import { Button } from "@formfit/ui/button"

import { BrandMark } from "@/components/brand-mark"
import { Demo } from "@/components/landing/demo"
import { FeaturedCoaches } from "@/components/landing/featured-coaches"
import { SiteHeader } from "@/components/landing/site-header"

const audiences = [
  {
    icon: Dumbbell,
    title: "Personal trainers",
    body: "Know what clients do on the days you don't meet.",
  },
  {
    icon: Video,
    title: "Online coaches",
    body: "Coach from anywhere, with every client in one place.",
  },
  {
    icon: Sprout,
    title: "Coaches starting out",
    body: "Look professional from your very first client.",
  },
]

const extras = [
  { icon: MessageCircle, title: "Chat", body: "Work messages, away from your personal ones." },
  { icon: Camera, title: "Progress", body: "Weight, measurements and photos over time." },
  { icon: SquarePlay, title: "Exercise videos", body: "Add your own YouTube links." },
  { icon: UtensilsCrossed, title: "Your own library", body: "Save your exercises and foods once." },
  { icon: IdCard, title: "Your public page", body: "One link that shows what you offer." },
  { icon: Smartphone, title: "On their phone", body: "No app store. Add it to the home screen." },
]

const steps = [
  { title: "Sign up", body: "We review new coaches and email you when you're in." },
  { title: "Invite a client", body: "They get an email with a link to join you." },
  { title: "Send the plan", body: "They log it. You see how it went." },
]

const faqs = [
  { q: "Is it really free?", a: "Yes, for coaches and their clients, for now." },
  {
    q: "Can clients join without a coach?",
    a: "No. Clients join when their coach invites them.",
  },
  {
    q: "Can other coaches see my clients?",
    a: "No. Each coach sees only their own clients.",
  },
]

export function LandingPage({
  signupUrl,
  loginUrl,
  clientLoginUrl,
}: {
  signupUrl: string
  loginUrl: string
  clientLoginUrl: string
}) {
  return (
    <div id="top" className="min-h-svh bg-background">
      <SiteHeader signupUrl={signupUrl} loginUrl={loginUrl} />

      <main>
        <section className="bg-[radial-gradient(ellipse_at_top,_oklch(0.94_0.05_155),_transparent_60%)] px-4 pb-16 pt-12 sm:px-6 sm:pt-16 lg:px-8">
          <div className="landing-fade-up mx-auto max-w-2xl text-center">
            <h1 className="text-[2.6rem] font-semibold leading-[1.05] tracking-tight text-balance sm:text-6xl">
              Send the plan. <span className="text-primary">See it done.</span>
            </h1>
            <p className="mx-auto mt-4 max-w-lg text-base text-muted-foreground text-pretty sm:text-lg">
              Workouts, diet plans, check-ins and chat for fitness coaches and their clients.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-3">
              <StartButton signupUrl={signupUrl} />
              <span className="text-sm text-muted-foreground">No card needed</span>
            </div>
          </div>
          <h2 className="sr-only">Try it</h2>
          <div className="mt-10">
            <Demo />
          </div>
        </section>

        <section className="border-t border-border px-4 py-14 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-5xl">
            <h2 className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">
              Who it&apos;s for
            </h2>
            <ul className="mt-8 grid gap-6 md:grid-cols-3 md:gap-8">
              {audiences.map(({ icon: Icon, title, body }) => (
                <li key={title} className="flex gap-4 md:flex-col md:items-center md:text-center">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div>
                    <h3 className="font-semibold">{title}</h3>
                    <p className="mt-0.5 text-sm text-muted-foreground text-pretty">{body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <Suspense fallback={null}>
          <FeaturedCoaches signupUrl={signupUrl} />
        </Suspense>

        <section className="border-y border-border bg-muted/40 px-4 py-14 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-5xl">
            <h2 className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">
              Also included
            </h2>
            <ul className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
              {extras.map(({ icon: Icon, title, body }) => (
                <li
                  key={title}
                  className="rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/40 sm:p-5"
                >
                  <Icon className="size-5 text-primary" aria-hidden />
                  <h3 className="mt-3 text-sm font-semibold sm:text-base">{title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="px-4 py-14 sm:px-6 lg:px-8">
          <div className="mx-auto grid max-w-5xl gap-12 md:grid-cols-2">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Start in 3 steps</h2>
              <ol className="mt-6 space-y-5">
                {steps.map(({ title, body }, index) => (
                  <li key={title} className="flex gap-4">
                    <span
                      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
                      aria-hidden
                    >
                      {index + 1}
                    </span>
                    <div>
                      <h3 className="font-semibold">{title}</h3>
                      <p className="mt-0.5 text-sm text-muted-foreground">{body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Quick answers</h2>
              <div className="mt-4 divide-y divide-border">
                {faqs.map(({ q, a }) => (
                  <details key={q} className="group">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg py-4 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                      {q}
                      <Plus
                        className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-45"
                        aria-hidden
                      />
                    </summary>
                    <p className="pb-4 pr-8 text-sm text-muted-foreground">{a}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="bg-primary px-4 py-14 text-center text-primary-foreground sm:px-6">
          <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Try it with one client.
          </h2>
          <div className="mt-6">
            <StartButton signupUrl={signupUrl} variant="secondary" />
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-col items-center gap-5 px-4 py-8 text-sm text-muted-foreground sm:px-6 md:flex-row md:justify-between lg:px-8">
        <BrandMark />
        <nav aria-label="Footer" className="flex flex-wrap justify-center gap-x-5 gap-y-3">
          <a href={loginUrl} className="hover:text-foreground">
            Coach sign in
          </a>
          <a href={clientLoginUrl} className="hover:text-foreground">
            Client sign in
          </a>
          <Link href="/privacy" className="hover:text-foreground">
            Privacy policy
          </Link>
          <Link href="/terms" className="hover:text-foreground">
            Terms of service
          </Link>
        </nav>
        <p className="text-xs">© 2026 CoachCulture</p>
      </footer>
    </div>
  )
}

function StartButton({
  signupUrl,
  variant,
}: {
  signupUrl: string
  variant?: "secondary"
}) {
  return (
    <Button
      nativeButton={false}
      variant={variant}
      className="h-12 rounded-full px-6 text-base"
      render={<a href={signupUrl} />}
    >
      Start free
      <ArrowRight data-icon="inline-end" />
    </Button>
  )
}
