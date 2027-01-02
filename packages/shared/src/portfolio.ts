/** A coach's public page: what it holds, and the rules for what goes in it. */

export const PORTFOLIO_LIMITS = {
  username: 30,
  name: 80,
  headline: 120,
  bio: 1500,
  city: 80,
  tag: 40,
  languages: 10,
  specialities: 12,
  certifications: 12,
  services: 8,
  faqs: 10,
  gallery: 6,
  itemTitle: 120,
  itemText: 500,
  price: 60,
  answer: 800,
  years: 70,
} as const

/** Pages the site has or may want. Keep in step with the coach_portfolios migration. */
export const RESERVED_USERNAMES = [
  "about", "account", "admin", "administrator", "api", "app", "apps", "auth", "billing",
  "blog", "careers", "client", "clients", "coach", "coachculture", "coaches", "contact",
  "dashboard", "demo", "docs", "download", "explore", "faq", "features", "formfit", "help",
  "home", "icon", "invite", "legal", "login", "logout", "manifest", "news", "official",
  "portfolio", "pricing", "privacy", "product", "profile", "robots", "search", "security",
  "settings", "signin", "signup", "sitemap", "static", "status", "support", "team", "terms",
  "undefined", "www",
]

export const USERNAME_RE = /^[a-z][a-z0-9_-]{2,29}$/

export const SPECIALITY_IDEAS = [
  "Fat loss",
  "Muscle gain",
  "Strength",
  "Beginners",
  "Home workouts",
  "Women's fitness",
  "Post-pregnancy",
  "Seniors",
  "Mobility",
  "Yoga",
  "Running",
  "Sports nutrition",
]

export const TRAINING_LABELS = {
  online: "Online",
  in_person: "In person",
  both: "Online and in person",
} as const

export type Training = "" | keyof typeof TRAINING_LABELS
export type Certification = { name: string; issuer: string; year: string }
export type Service = { name: string; description: string; price: string }
export type Faq = { question: string; answer: string }

export type PortfolioContent = {
  username: string
  name: string
  headline: string
  bio: string
  city: string
  training: Training
  yearsExperience: number | null
  languages: string[]
  specialities: string[]
  /** Digits with the country code, ready for wa.me. */
  whatsapp: string
  instagram: string
  certifications: Certification[]
  services: Service[]
  faqs: Faq[]
  /** Paths in the portfolio bucket. */
  photo: string | null
  gallery: string[]
}

/** The same content as visitors get it, with pictures as full addresses. */
export type PublicPortfolio = PortfolioContent

/** What the landing site's home page shows of a coach. */
export type FeaturedCoach = Pick<
  PortfolioContent,
  | "username"
  | "name"
  | "headline"
  | "city"
  | "training"
  | "yearsExperience"
  | "specialities"
  | "photo"
>

type Parsed = { ok: true; value: PortfolioContent } | { ok: false; error: string }

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "")
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const field = (item: unknown, key: string) =>
  text(item && typeof item === "object" ? (item as Record<string, unknown>)[key] : "")

function tags(value: unknown) {
  const seen = new Map<string, string>()
  for (const item of list(value)) {
    const tag = text(item)
    if (tag && !seen.has(tag.toLowerCase())) seen.set(tag.toLowerCase(), tag)
  }
  return [...seen.values()]
}

/** "+91 98765 43210" to digits. Ten digits alone are taken as an Indian number. */
export function cleanWhatsapp(value: string) {
  const digits = value.replace(/\D/g, "").replace(/^0+/, "")
  return digits.length === 10 ? `91${digits}` : digits
}

/** A pasted profile link or @name to just the name. */
export function cleanInstagram(value: string) {
  return value
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "")
    .replace(/^@/, "")
    .replace(/[/?#].*$/, "")
}

export function suggestUsername(name: string) {
  const username = name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .replace(/^[0-9]+/, "")
    .slice(0, PORTFOLIO_LIMITS.username)
  return USERNAME_RE.test(username) && !RESERVED_USERNAMES.includes(username) ? username : ""
}

/** Checks what a coach typed. Rows they left empty are dropped, not refused. */
export function parsePortfolio(input: unknown, publish: boolean): Parsed {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>
  const fail = (error: string): Parsed => ({ ok: false, error })
  const max = PORTFOLIO_LIMITS

  const username = text(raw.username).toLowerCase()
  if (!USERNAME_RE.test(username)) {
    return fail(
      "Choose a username of 3 to 30 letters, numbers, - or _, starting with a letter."
    )
  }
  if (RESERVED_USERNAMES.includes(username)) return fail("That username isn't available.")

  const name = text(raw.name)
  const headline = text(raw.headline)
  const bio = text(raw.bio)
  const city = text(raw.city)
  if (!name) return fail("Add your name.")
  if (name.length > max.name) return fail(`Keep your name under ${max.name} characters.`)
  if (publish && !headline) return fail("Add a headline before publishing.")
  if (headline.length > max.headline) {
    return fail(`Keep the headline under ${max.headline} characters.`)
  }
  if (bio.length > max.bio) return fail(`Keep your bio under ${max.bio} characters.`)
  if (city.length > max.city) return fail(`Keep the city under ${max.city} characters.`)

  const training = text(raw.training)
  if (training && !Object.hasOwn(TRAINING_LABELS, training)) return fail("Choose how you train.")

  const years = raw.yearsExperience ?? null
  if (years !== null && !(Number.isInteger(years) && Number(years) >= 0 && Number(years) <= max.years)) {
    return fail(`Years of experience must be a whole number from 0 to ${max.years}.`)
  }

  const languages = tags(raw.languages)
  const specialities = tags(raw.specialities)
  if (languages.length > max.languages) return fail(`Add up to ${max.languages} languages.`)
  if (specialities.length > max.specialities) {
    return fail(`Add up to ${max.specialities} specialities.`)
  }
  if ([...languages, ...specialities].some((tag) => tag.length > max.tag)) {
    return fail(`Keep each language and speciality under ${max.tag} characters.`)
  }

  const whatsapp = cleanWhatsapp(text(raw.whatsapp))
  if (whatsapp ? !/^[1-9][0-9]{7,14}$/.test(whatsapp) : text(raw.whatsapp)) {
    return fail("Enter a WhatsApp number with its country code, like +91 98765 43210.")
  }
  const instagram = cleanInstagram(text(raw.instagram))
  if (instagram ? !/^[A-Za-z0-9._]{1,30}$/.test(instagram) : text(raw.instagram)) {
    return fail("Enter your Instagram username, like coach.asha.")
  }

  const certifications = list(raw.certifications)
    .map((item) => ({
      name: field(item, "name"),
      issuer: field(item, "issuer"),
      year: field(item, "year"),
    }))
    .filter((item) => item.name || item.issuer || item.year)
  if (certifications.length > max.certifications) {
    return fail(`Add up to ${max.certifications} certifications.`)
  }
  for (const item of certifications) {
    if (!item.name) return fail("Give each certification a name.")
    if (item.name.length > max.itemTitle || item.issuer.length > max.itemTitle) {
      return fail(`Keep certification details under ${max.itemTitle} characters.`)
    }
    if (item.year && !/^(19|20)\d\d$/.test(item.year)) {
      return fail("Enter each certification's year as four digits, like 2021.")
    }
  }

  const services = list(raw.services)
    .map((item) => ({
      name: field(item, "name"),
      description: field(item, "description"),
      price: field(item, "price"),
    }))
    .filter((item) => item.name || item.description || item.price)
  if (services.length > max.services) return fail(`Add up to ${max.services} services.`)
  for (const item of services) {
    if (!item.name) return fail("Give each service a name.")
    if (
      item.name.length > max.itemTitle ||
      item.description.length > max.itemText ||
      item.price.length > max.price
    ) {
      return fail(`The service "${item.name.slice(0, 30)}" is too long. Shorten it.`)
    }
  }

  const faqs = list(raw.faqs)
    .map((item) => ({ question: field(item, "question"), answer: field(item, "answer") }))
    .filter((item) => item.question || item.answer)
  if (faqs.length > max.faqs) return fail(`Add up to ${max.faqs} questions.`)
  for (const item of faqs) {
    if (!item.question || !item.answer) return fail("Give each question an answer.")
    if (item.question.length > max.itemTitle || item.answer.length > max.answer) {
      return fail(`The question "${item.question.slice(0, 30)}" is too long. Shorten it.`)
    }
  }

  const gallery = list(raw.gallery).map(text).filter(Boolean)
  if (gallery.length > max.gallery) return fail(`Add up to ${max.gallery} photos.`)

  return {
    ok: true,
    value: {
      username,
      name,
      headline,
      bio,
      city,
      training: training as Training,
      yearsExperience: years as number | null,
      languages,
      specialities,
      whatsapp,
      instagram,
      certifications,
      services,
      faqs,
      photo: text(raw.photo) || null,
      gallery,
    },
  }
}

/** Swaps picture paths for the addresses visitors load them from. */
export function portfolioPictureUrl(path: string, supabaseUrl: string) {
  return `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/portfolio/${path}`
}

export function withPictureUrls(content: PortfolioContent, supabaseUrl: string): PublicPortfolio {
  return {
    ...content,
    photo: content.photo && portfolioPictureUrl(content.photo, supabaseUrl),
    gallery: content.gallery.map((path) => portfolioPictureUrl(path, supabaseUrl)),
  }
}
