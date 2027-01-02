/** How coaches can say they found us. Keep in step with the heard_from migration. */
export const HEARD_FROM = {
  instagram: "Instagram",
  whatsapp: "WhatsApp",
  friend: "A friend",
  coach: "Another coach",
  search: "Google search",
  other: "Something else",
} as const

export type HeardFrom = keyof typeof HEARD_FROM

export const HEARD_FROM_DETAIL_MAX = 100

export const isHeardFrom = (value: unknown): value is HeardFrom =>
  typeof value === "string" && Object.hasOwn(HEARD_FROM, value)

/** An answer in words: what they typed, if they typed anything. */
export function heardFromLabel(source: string, detail = "") {
  return detail || (isHeardFrom(source) ? HEARD_FROM[source] : source)
}
