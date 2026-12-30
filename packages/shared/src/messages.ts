/** Chat between a client and their coach, as both apps show it. */

export const MAX_MESSAGE_LENGTH = 2000

export type ChatMessage = {
  id: string
  /** The order it arrived in. */
  seq: number
  mine: boolean
  body: string
  at: string
  read: boolean
}

/** Oldest first. */
export type ChatPage = {
  messages: ChatMessage[]
  /** Whether there are earlier ones. */
  more: boolean
}

export type Conversation = {
  clientId: string
  name: string
  /** False once the coach has made the client inactive: read only. */
  active: boolean
  last: { body: string; mine: boolean; at: string } | null
  unread: number
}

/**
 * Adds a newly loaded page to what is on screen. The page wins, since it knows
 * what has been read. If so much was said in between that the latest page
 * doesn't reach what was there, start again from it instead of leaving a gap.
 */
export function mergeLatest(current: ChatPage, latest: ChatPage): ChatPage {
  const newest = current.messages.at(-1)
  const oldestLoaded = latest.messages[0]
  if (!newest || !oldestLoaded || (latest.more && oldestLoaded.seq > newest.seq)) {
    return oldestLoaded ? latest : current
  }
  return {
    messages: [
      ...current.messages.filter((message) => message.seq < oldestLoaded.seq),
      ...latest.messages,
    ],
    more: oldestLoaded.seq <= current.messages[0].seq ? latest.more : current.more,
  }
}

/** Adds an earlier page above what is on screen. */
export function addEarlier(current: ChatPage, earlier: ChatPage): ChatPage {
  const first = current.messages[0]?.seq ?? Infinity
  return {
    messages: [...earlier.messages.filter((message) => message.seq < first), ...current.messages],
    more: earlier.more,
  }
}

/** Splits text so web addresses can be links. Everything else stays text. */
export function splitLinks(text: string): { text: string; href?: string }[] {
  return text
    .split(/(https?:\/\/[^\s<>"]+)/)
    .flatMap((part, index) => {
      if (index % 2 === 0) return [{ text: part }]
      // A full stop or bracket after a link belongs to the sentence.
      const end = part.match(/[.,!?;:)\]']+$/)?.[0] ?? ""
      const href = part.slice(0, part.length - end.length)
      return [URL.canParse(href) ? { text: href, href } : { text: href }, { text: end }]
    })
    .filter((part) => part.text)
}
