import assert from "node:assert/strict"
import test from "node:test"

import {
  type ChatPage,
  addEarlier,
  mergeLatest,
  splitLinks,
} from "../../packages/shared/src/messages.ts"

const page = (from: number, to: number, more = false, read = false): ChatPage => ({
  messages: Array.from({ length: to - from + 1 }, (_, i) => ({
    id: `m${from + i}`,
    seq: from + i,
    mine: false,
    body: "Hi",
    at: "2026-12-30T10:00:00Z",
    read,
  })),
  more,
})
const seqs = ({ messages }: ChatPage) => messages.map((message) => message.seq)

test("new messages join the ones on screen, once each", () => {
  const merged = mergeLatest(page(1, 5), page(3, 7, true, true))
  assert.deepEqual(seqs(merged), [1, 2, 3, 4, 5, 6, 7])
  assert.equal(merged.more, false, "the start of the chat is already on screen")
  assert.deepEqual(merged.messages.map((m) => m.read), [false, false, true, true, true, true, true])
})

test("a chat too far behind starts again rather than leaving a gap", () => {
  assert.deepEqual(seqs(mergeLatest(page(1, 5), page(60, 62, true))), [60, 61, 62])
  // Other chats use numbers too, so a jump alone doesn't mean anything is missing.
  assert.deepEqual(seqs(mergeLatest(page(1, 2), page(1, 2))), [1, 2])
})

test("an empty chat fills up, and an empty answer changes nothing", () => {
  const empty: ChatPage = { messages: [], more: false }
  assert.deepEqual(seqs(mergeLatest(empty, page(1, 2))), [1, 2])
  assert.deepEqual(seqs(mergeLatest(page(1, 2), empty)), [1, 2])
})

test("earlier messages go above", () => {
  const merged = addEarlier(page(5, 6, true), page(3, 5, true))
  assert.deepEqual(seqs(merged), [3, 4, 5, 6])
  assert.equal(merged.more, true)
})

test("only web addresses become links", () => {
  assert.deepEqual(splitLinks("Watch https://youtu.be/abc?t=1. Then rest."), [
    { text: "Watch " },
    { text: "https://youtu.be/abc?t=1", href: "https://youtu.be/abc?t=1" },
    { text: "." },
    { text: " Then rest." },
  ])
  assert.deepEqual(splitLinks("javascript:alert(1)"), [{ text: "javascript:alert(1)" }])
  assert.deepEqual(splitLinks("https://"), [{ text: "https://" }])
})
