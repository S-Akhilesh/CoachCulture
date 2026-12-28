import {
  AtSign,
  Award,
  Globe,
  Languages,
  MapPin,
  MessageCircle,
  Timer,
} from "lucide-react"
import { cn } from "cn"

import { LogoMark } from "./logo-mark"

type Portfolio = {
  name: string
  headline: string
  bio: string
  city: string
  training: "" | "online" | "in_person" | "both"
  yearsExperience: number | null
  languages: string[]
  specialities: string[]
  whatsapp: string
  instagram: string
  certifications: { name: string; issuer: string; year: string }[]
  services: { name: string; description: string; price: string }[]
  faqs: { question: string; answer: string }[]
  /** Full picture addresses. */
  photo: string | null
  gallery: string[]
}

const training = {
  online: "Trains online",
  in_person: "Trains in person",
  both: "Trains online and in person",
}

/**
 * A coach's public page. The landing site shows it to visitors and the coach
 * app previews it, so sizes follow the container, not the window. Sections the
 * coach left empty don't appear.
 */
export function PortfolioPage({
  portfolio,
  homeUrl,
}: {
  portfolio: Portfolio
  homeUrl: string
}) {
  const first = portfolio.name.split(" ")[0]
  const facts = [
    portfolio.city && { icon: MapPin, text: portfolio.city },
    portfolio.training && { icon: Globe, text: training[portfolio.training] },
    portfolio.yearsExperience && {
      icon: Timer,
      text: `${portfolio.yearsExperience} ${portfolio.yearsExperience === 1 ? "year" : "years"} of experience`,
    },
    portfolio.languages.length > 0 && {
      icon: Languages,
      text: `Speaks ${portfolio.languages.join(", ")}`,
    },
  ].filter((fact) => fact !== "" && fact !== false && fact !== null && fact !== 0)
  const hasContact = Boolean(portfolio.whatsapp || portfolio.instagram)

  return (
    <div className="@container bg-background text-foreground">
      <header className="bg-primary/[0.07]">
        <div className="mx-auto grid max-w-5xl items-center gap-8 px-5 py-10 @3xl:grid-cols-[minmax(0,1fr)_20rem] @3xl:gap-14 @3xl:px-8 @3xl:py-20">
          <div className="min-w-0 @3xl:order-first">
            <h1 className="text-4xl font-semibold tracking-tight text-balance break-words @3xl:text-6xl">
              {portfolio.name}
            </h1>
            {portfolio.headline ? (
              <p className="mt-3 text-lg text-pretty break-words text-muted-foreground @3xl:text-xl">
                {portfolio.headline}
              </p>
            ) : null}
            {facts.length > 0 ? (
              <ul className="mt-6 space-y-2 text-sm">
                {facts.map((fact) => (
                  <li key={fact.text} className="flex items-start gap-2.5">
                    <fact.icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                    <span className="min-w-0 break-words">{fact.text}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            <Contact portfolio={portfolio} first={first} className="mt-8" />
          </div>
          {portfolio.photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- already sized on upload
            <img
              src={portfolio.photo}
              alt={portfolio.name}
              className="order-first aspect-[4/5] w-full max-w-80 rounded-3xl bg-muted object-cover @3xl:order-none"
            />
          ) : null}
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-14 px-5 py-12 @3xl:space-y-20 @3xl:px-8 @3xl:py-20">
        {portfolio.bio || portfolio.specialities.length > 0 ? (
          <Section title={`About ${first}`}>
            {portfolio.bio ? (
              <p className="max-w-prose leading-relaxed break-words whitespace-pre-line">
                {portfolio.bio}
              </p>
            ) : null}
            {portfolio.specialities.length > 0 ? (
              <ul className={cn("flex flex-wrap gap-2", portfolio.bio && "mt-6")} aria-label="Specialities">
                {portfolio.specialities.map((item) => (
                  <li
                    key={item}
                    className="rounded-full bg-primary/10 px-3.5 py-1.5 text-sm font-medium text-primary"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            ) : null}
          </Section>
        ) : null}

        {portfolio.services.length > 0 ? (
          <Section title="Services">
            <ul className="divide-y divide-border border-y border-border">
              {portfolio.services.map((service, index) => (
                <li key={index} className="py-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                    <h3 className="min-w-0 font-semibold break-words">{service.name}</h3>
                    {service.price ? (
                      <p className="font-medium text-primary">{service.price}</p>
                    ) : null}
                  </div>
                  {service.description ? (
                    <p className="mt-1.5 max-w-prose text-sm leading-relaxed break-words whitespace-pre-line text-muted-foreground">
                      {service.description}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {portfolio.certifications.length > 0 ? (
          <Section title="Certifications">
            <ul className="grid gap-x-8 gap-y-5 @xl:grid-cols-2">
              {portfolio.certifications.map((item, index) => (
                <li key={index} className="flex gap-3">
                  <Award className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                  <div className="min-w-0">
                    <p className="font-medium break-words">{item.name}</p>
                    {item.issuer || item.year ? (
                      <p className="text-sm break-words text-muted-foreground">
                        {[item.issuer, item.year].filter(Boolean).join(", ")}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {portfolio.gallery.length > 0 ? (
          <Section title="Photos">
            <ul className="grid grid-cols-2 gap-3 @3xl:grid-cols-3 @3xl:gap-4">
              {portfolio.gallery.map((url, index) => (
                <li key={url}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- already sized on upload */}
                  <img
                    src={url}
                    alt={`${portfolio.name}, photo ${index + 1}`}
                    loading="lazy"
                    className="aspect-square w-full rounded-2xl bg-muted object-cover"
                  />
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {portfolio.faqs.length > 0 ? (
          <Section title="Common questions">
            <div className="divide-y divide-border border-y border-border">
              {portfolio.faqs.map((faq, index) => (
                <details key={index} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 break-words">{faq.question}</span>
                    <span
                      className="text-xl leading-none text-primary transition-transform group-open:rotate-45"
                      aria-hidden
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-2 max-w-prose text-sm leading-relaxed break-words whitespace-pre-line text-muted-foreground">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </Section>
        ) : null}

        {hasContact ? (
          <section className="rounded-3xl bg-primary/[0.07] px-6 py-10 @3xl:px-12 @3xl:py-14">
            <h2 className="text-2xl font-semibold tracking-tight text-balance break-words @3xl:text-3xl">
              Train with {first}
            </h2>
            <p className="mt-2 text-muted-foreground">
              Send a message to ask a question or get started.
            </p>
            <Contact portfolio={portfolio} first={first} className="mt-6" />
          </section>
        ) : null}
      </main>

      <footer className="border-t border-border px-5 py-8 text-center text-sm text-muted-foreground">
        <a href={homeUrl} className="inline-flex items-center gap-2 hover:text-foreground">
          <LogoMark className="size-5" />
          Made with CoachCulture
        </a>
      </footer>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-5 text-2xl font-semibold tracking-tight break-words @3xl:text-3xl">
        {title}
      </h2>
      {children}
    </section>
  )
}

function Contact({
  portfolio,
  first,
  className,
}: {
  portfolio: Portfolio
  first: string
  className?: string
}) {
  if (!portfolio.whatsapp && !portfolio.instagram) return null
  const button =
    "inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50"

  return (
    <div className={cn("flex flex-wrap gap-3", className)}>
      {portfolio.whatsapp ? (
        <a
          href={`https://wa.me/${portfolio.whatsapp}?text=${encodeURIComponent(`Hi ${first}, I found your page on CoachCulture.`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(button, "bg-primary text-primary-foreground hover:bg-primary/85")}
        >
          <MessageCircle className="size-4" aria-hidden />
          Message on WhatsApp
        </a>
      ) : null}
      {portfolio.instagram ? (
        <a
          href={`https://www.instagram.com/${portfolio.instagram}/`}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(button, "border border-border bg-background hover:bg-muted")}
        >
          <AtSign className="size-4" aria-hidden />
          Instagram
        </a>
      ) : null}
    </div>
  )
}
