import { Archivo } from "next/font/google"
import {
  ArrowUpRight,
  AtSign,
  Globe,
  Languages,
  MapPin,
  MessageCircle,
  Plus,
  Timer,
} from "lucide-react"
import { cn } from "cn"

import { LogoMark } from "./logo-mark"

// Wide and heavy, for the name and headings only.
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"] })
const display = cn(archivo.className, "font-extrabold tracking-tight [font-stretch:115%]")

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

const page = "mx-auto w-full max-w-6xl px-5 @3xl:px-8"

/**
 * Photo grids with no gaps in the last row, on phones (two columns) and wider.
 * `lead` is how the first photo grows to fill the space.
 */
const galleries: Record<number, { grid: string; lead: string }> = {
  1: { grid: "grid-cols-1", lead: "aspect-[4/3] @3xl:aspect-[2/1]" },
  2: { grid: "grid-cols-2", lead: "" },
  3: { grid: "grid-cols-2 @3xl:grid-cols-3", lead: "col-span-2 @3xl:col-span-1" },
  4: { grid: "grid-cols-2 @3xl:grid-cols-4", lead: "" },
  5: { grid: "grid-cols-2 @3xl:grid-cols-4", lead: "col-span-2 @3xl:row-span-2" },
  6: { grid: "grid-cols-2 @3xl:grid-cols-3", lead: "" },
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
  const hasSections = Boolean(
    portfolio.bio ||
      portfolio.specialities.length ||
      portfolio.services.length ||
      portfolio.certifications.length ||
      portfolio.gallery.length ||
      portfolio.faqs.length
  )
  const longName = portfolio.name.length > 22
  const gallery = galleries[Math.min(portfolio.gallery.length, 6)]

  return (
    <div className="@container flex min-h-svh flex-col bg-background text-foreground">
      <header
        className={cn(
          "relative overflow-hidden bg-primary text-primary-foreground",
          !hasSections && "grid grow"
        )}
      >
        <div
          className={cn(
            "grid",
            portfolio.photo && "@3xl:min-h-[34rem] @3xl:grid-cols-[minmax(0,1fr)_42%] @5xl:min-h-[40rem]"
          )}
        >
          {portfolio.photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- already sized on upload
            <img
              src={portfolio.photo}
              alt={portfolio.name}
              className="aspect-square w-full bg-muted object-cover @lg:aspect-[4/3] @3xl:absolute @3xl:inset-y-0 @3xl:right-0 @3xl:aspect-auto @3xl:h-full @3xl:w-[42%]"
            />
          ) : (
            <LogoMark className="absolute -right-24 bottom-0 size-80 text-primary-foreground opacity-15 @3xl:-top-24 @3xl:bottom-auto @3xl:-right-20 @3xl:size-[38rem]" />
          )}
          <div
            className={cn(
              "relative flex min-w-0 flex-col justify-center py-10 pr-5 pl-5 @3xl:py-16 @3xl:pr-12 @3xl:pl-[max(2rem,calc((100cqw-72rem)/2+2rem))]",
              !portfolio.photo && "py-20 @3xl:py-32"
            )}
          >
            <h1
              className={cn(
                display,
                "leading-[0.95] text-balance break-words",
                longName
                  ? "text-4xl @3xl:text-5xl @5xl:text-6xl"
                  : "text-5xl @3xl:text-6xl @5xl:text-7xl"
              )}
            >
              {portfolio.name}
            </h1>
            {portfolio.headline ? (
              <p className="mt-4 max-w-xl text-xl leading-snug text-pretty break-words text-primary-foreground/90 @3xl:mt-6 @3xl:text-2xl">
                {portfolio.headline}
              </p>
            ) : null}
            <Contact portfolio={portfolio} first={first} className="mt-8 @3xl:mt-10" />
          </div>
        </div>
      </header>

      {facts.length > 0 ? (
        <div className="border-b border-border">
          <ul
            className={cn(
              page,
              "flex flex-col gap-3 py-6 @3xl:flex-row @3xl:flex-wrap @3xl:gap-x-10 @5xl:justify-between"
            )}
          >
            {facts.map((fact) => (
              <li key={fact.text} className="flex min-w-0 items-start gap-3 font-medium">
                <fact.icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0 break-words">{fact.text}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <main className={cn(page, hasSections && "grow space-y-16 py-14 @3xl:space-y-28 @3xl:py-24")}>
        {portfolio.bio || portfolio.specialities.length > 0 ? (
          <Section title={`About ${first}`}>
            {portfolio.bio ? (
              <p
                className={cn(
                  "max-w-prose text-pretty break-words whitespace-pre-line",
                  portfolio.bio.length <= 180
                    ? "text-2xl leading-snug @3xl:text-3xl"
                    : "text-lg leading-relaxed"
                )}
              >
                {portfolio.bio}
              </p>
            ) : null}
            {portfolio.specialities.length > 0 ? (
              <ul
                className={cn("flex flex-wrap gap-2.5", portfolio.bio && "mt-8")}
                aria-label="Specialities"
              >
                {portfolio.specialities.map((item) => (
                  <li
                    key={item}
                    className="max-w-full rounded-full border-2 border-primary px-4 py-1.5 font-semibold break-words text-primary"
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
            <ul
              className={cn(
                "grid gap-4",
                portfolio.services.length > 1 && "@2xl:grid-cols-2"
              )}
            >
              {portfolio.services.map((service, index) => (
                <li
                  key={index}
                  className="flex min-w-0 flex-col rounded-2xl bg-primary/[0.08] p-6 @2xl:last:odd:col-span-full @3xl:p-8"
                >
                  <h3 className="text-xl font-semibold text-balance break-words">{service.name}</h3>
                  {service.price ? (
                    <p className="mt-2 text-3xl font-bold tracking-tight break-words text-primary">
                      {service.price}
                    </p>
                  ) : null}
                  {service.description ? (
                    <p className="mt-3 max-w-prose leading-relaxed break-words whitespace-pre-line text-foreground/75">
                      {service.description}
                    </p>
                  ) : null}
                  {portfolio.whatsapp ? (
                    <div className="mt-auto pt-6">
                      <a
                        href={whatsappUrl(
                          portfolio.whatsapp,
                          `Hi ${first}, I found your page on CoachCulture. I'd like to know more about "${service.name}".`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Ask about ${service.name} on WhatsApp`}
                        className="inline-flex items-center gap-1.5 rounded-sm py-1 font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        Ask about this
                        <ArrowUpRight className="size-4" aria-hidden />
                      </a>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {portfolio.certifications.length > 0 ? (
          <Section title="Certifications">
            <ul className="divide-y divide-border border-y border-border">
              {portfolio.certifications.map((item, index) => (
                <li
                  key={index}
                  className="flex flex-col gap-x-8 gap-y-1 py-5 @2xl:flex-row @2xl:items-baseline @2xl:justify-between"
                >
                  <p className="min-w-0 text-lg font-semibold break-words">{item.name}</p>
                  {item.issuer || item.year ? (
                    <p className="min-w-0 break-words text-muted-foreground @2xl:text-right">
                      {[item.issuer, item.year].filter(Boolean).join(", ")}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {gallery ? (
          <section>
            <Heading>Photos</Heading>
            <ul className={cn("mt-6 grid gap-3 @3xl:mt-8 @3xl:gap-4", gallery.grid)}>
              {portfolio.gallery.map((url, index) => (
                <li
                  key={url}
                  className={cn("aspect-square", index === 0 && gallery.lead)}
                >
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block size-full overflow-hidden rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- already sized on upload */}
                    <img
                      src={url}
                      alt={`${portfolio.name}, photo ${index + 1}`}
                      loading="lazy"
                      className="size-full rounded-xl border border-foreground/10 bg-muted object-cover"
                    />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {portfolio.faqs.length > 0 ? (
          <Section title="Common questions">
            <div className="divide-y divide-border border-y border-border">
              {portfolio.faqs.map((faq, index) => (
                <details key={index} className="group">
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-6 rounded-sm py-5 text-lg font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 break-words">{faq.question}</span>
                    <Plus
                      className="mt-1 size-5 shrink-0 text-primary transition-transform group-open:rotate-45 motion-reduce:transition-none"
                      aria-hidden
                    />
                  </summary>
                  <p className="max-w-prose pb-6 leading-relaxed break-words whitespace-pre-line text-foreground/75">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </Section>
        ) : null}
      </main>

      <footer className="bg-primary text-primary-foreground">
        {/* On a page this short, the buttons at the top are still in view. */}
        {hasContact && hasSections ? (
          <section className={cn(page, "pt-14 pb-10 @3xl:pt-24 @3xl:pb-16")}>
            <h2
              className={cn(
                display,
                "text-4xl leading-none text-balance break-words @3xl:text-6xl"
              )}
            >
              Train with {first}
            </h2>
            <p className="mt-4 text-lg text-primary-foreground/90 @3xl:text-xl">
              Send a message to ask a question or get started.
            </p>
            <Contact portfolio={portfolio} first={first} className="mt-8" />
          </section>
        ) : null}
        <div className={cn(page, "py-6 text-sm")}>
          <a
            href={homeUrl}
            className="inline-flex items-center gap-2 rounded-sm text-primary-foreground/90 outline-none hover:text-primary-foreground focus-visible:ring-3 focus-visible:ring-primary-foreground/60"
          >
            <LogoMark className="size-5 text-primary-foreground" />
            Made with CoachCulture
          </a>
        </div>
      </footer>
    </div>
  )
}

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className={cn(display, "text-2xl leading-tight text-balance break-words @3xl:text-3xl")}>
      {children}
    </h2>
  )
}

/** The heading sits beside its content once there's room, above it on phones. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-6 @4xl:grid-cols-[17rem_minmax(0,1fr)] @4xl:gap-12">
      <Heading>{title}</Heading>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

const whatsappUrl = (number: string, message: string) =>
  `https://wa.me/${number}?text=${encodeURIComponent(message)}`

/** Contact buttons, for use on the green background. */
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
    "inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-primary-foreground/60"

  return (
    <div className={cn("flex flex-col gap-3 @md:flex-row @md:flex-wrap", className)}>
      {portfolio.whatsapp ? (
        <a
          href={whatsappUrl(portfolio.whatsapp, `Hi ${first}, I found your page on CoachCulture.`)}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(button, "bg-primary-foreground text-primary hover:bg-primary-foreground/90")}
        >
          <MessageCircle className="size-5" aria-hidden />
          Message on WhatsApp
        </a>
      ) : null}
      {portfolio.instagram ? (
        <a
          href={`https://www.instagram.com/${portfolio.instagram}/`}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            button,
            "border-2 border-primary-foreground/50 hover:border-primary-foreground hover:bg-primary-foreground/10"
          )}
        >
          <AtSign className="size-5" aria-hidden />
          Instagram
        </a>
      ) : null}
    </div>
  )
}
