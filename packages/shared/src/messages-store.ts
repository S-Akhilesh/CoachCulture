import "server-only"

import { after } from "next/server"

import { MAX_MESSAGE_LENGTH, type ChatPage, type Conversation } from "./messages"
import { reportError } from "./monitoring/server"
import { alertAboutMessage } from "./push/send"
import { createClient } from "./supabase/server"

/**
 * Reads and writes run with the signed-in person's session, so the rules in
 * 20270105120000_messages.sql decide what they can see and who they can write to.
 */

const PAGE_SIZE = 50
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Chat = { coachId: string; clientId: string; viewer: "coach" | "client" }

/** The latest messages, or the ones before a given message. */
export async function getChatPage(
  { coachId, clientId, viewer }: Chat,
  before?: number
): Promise<ChatPage> {
  const supabase = await createClient()
  let query = supabase
    .from("messages")
    .select("id, seq, from_coach, body, created_at, read_at")
    .eq("coach_id", coachId)
    .eq("client_id", clientId)
    .order("seq", { ascending: false })
    .limit(PAGE_SIZE + 1)
  if (before !== undefined) query = query.lt("seq", before)
  const { data, error } = await query
  if (error) throw new Error(error.message)

  return {
    messages: data
      .slice(0, PAGE_SIZE)
      .reverse()
      .map((row) => ({
        id: row.id,
        seq: row.seq,
        mine: row.from_coach === (viewer === "coach"),
        body: row.body,
        at: row.created_at,
        read: row.read_at !== null,
      })),
    more: data.length > PAGE_SIZE,
  }
}

/** Reads `before` from an address. Undefined when it is missing, null when it is wrong. */
export function beforeParam(url: string): number | undefined | null {
  const value = new URL(url).searchParams.get("before")
  if (value === null) return undefined
  const before = Number(value)
  return Number.isSafeInteger(before) && before > 0 ? before : null
}

export async function getUnreadCount(): Promise<number> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("unread_message_count")
  if (error) throw new Error(error.message)
  return data
}

/** The coach's chats, the latest first, then clients they haven't written to. */
export async function listConversations(): Promise<Conversation[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("list_conversations")
  if (error) throw new Error(error.message)
  return data.map((row) => ({
    clientId: row.client_id,
    name: row.full_name || row.email || "Unnamed client",
    active: row.active,
    last:
      row.last_body !== null && row.last_at !== null
        ? { body: row.last_body, mine: Boolean(row.last_from_coach), at: row.last_at }
        : null,
    unread: row.unread,
  }))
}

/** Who a client's messages go to: their active coach. */
export async function getMyCoach(clientId: string): Promise<{ id: string; name: string } | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("coach_clients")
    .select("coach_id, coach:profiles!coach_clients_coach_id_fkey(full_name)")
    .eq("client_id", clientId)
    .eq("status", "active")
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data && { id: data.coach_id, name: data.coach?.full_name || "Your coach" }
}

export type SendResult = { ok: true } | { ok: false; error: string }

/** Callers check who is signed in first. `id` is the browser's, so retrying is safe. */
export async function sendMessage(
  senderId: string,
  clientId: string,
  id: string,
  body: string
): Promise<SendResult> {
  if (![clientId, id].every((value) => typeof value === "string" && UUID_RE.test(value))) {
    return { ok: false, error: "That message couldn't be sent." }
  }
  if (typeof body !== "string" || !body.trim() || body.trim().length > MAX_MESSAGE_LENGTH) {
    return { ok: false, error: `Messages can be up to ${MAX_MESSAGE_LENGTH} characters.` }
  }

  const supabase = await createClient()
  const { error } = await supabase.rpc("send_message", {
    p_id: id,
    p_client_id: clientId,
    p_body: body,
  })
  if (!error) {
    after(() => alertAboutMessage(id, senderId))
    return { ok: true }
  }
  if (error.code === "54000") {
    return { ok: false, error: "That's a lot of messages. Wait a minute, then try again." }
  }
  if (error.code === "42501") {
    return { ok: false, error: "This chat is closed. Refresh the page." }
  }
  reportError("send message", error)
  return { ok: false, error: "Couldn't send. Check your connection and try again." }
}

/** Marks everything up to one message as read. Not worth interrupting anyone if it fails. */
export async function markRead(clientId: string, upTo: number): Promise<void> {
  if (typeof clientId !== "string" || !UUID_RE.test(clientId) || !Number.isSafeInteger(upTo)) return
  const supabase = await createClient()
  const { error } = await supabase.rpc("mark_messages_read", {
    p_client_id: clientId,
    p_up_to: upTo,
  })
  if (error) reportError("mark messages read", error)
}

/** Answers a request for messages, never kept by a browser or anything between. */
export async function chatResponse(what: string, load: () => Promise<unknown>): Promise<Response> {
  const headers = { "Cache-Control": "private, no-store" }
  try {
    return Response.json(await load(), { headers })
  } catch (error) {
    reportError(what, error)
    return Response.json({ error: "Couldn't load messages." }, { status: 500, headers })
  }
}

export const chatRefused = (status: 400 | 401 | 404) =>
  Response.json({ error: "Not available." }, { status, headers: { "Cache-Control": "no-store" } })
