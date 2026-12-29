import assert from "node:assert/strict"
import { test } from "node:test"

import {
  parseYouTubeLink,
  pickVideo,
  youTubeEmbed,
  youTubeLink,
} from "@formfit/shared/exercise-demos"

const id = "aqz-KE-bpKQ"

test("every kind of YouTube link gives the video", () => {
  for (const link of [
    `https://www.youtube.com/watch?v=${id}`,
    `https://m.youtube.com/watch?app=desktop&v=${id}&list=PL123`,
    `https://youtu.be/${id}?si=abc`,
    `youtube.com/shorts/${id}`,
    `https://www.youtube.com/embed/${id}`,
    `  https://www.youtube.com/live/${id}  `,
  ]) {
    assert.deepEqual(parseYouTubeLink(link), { id, start: 0 }, link)
  }
})

test("start times are kept", () => {
  const start = (time: string) => parseYouTubeLink(`https://youtu.be/${id}?t=${time}`)?.start
  assert.deepEqual(["90", "90s", "1m30s", "1h", "soon", "999999"].map(start), [90, 90, 90, 3600, 0, 0])
  const video = { id, start: 90 }
  assert.deepEqual(parseYouTubeLink(youTubeLink(video)), video)
  assert.deepEqual(parseYouTubeLink(youTubeEmbed(video)), video)
})

test("anything else is refused", () => {
  for (const link of [
    "",
    null,
    "bench press",
    "https://vimeo.com/12345678901",
    `https://youtube.com.evil.example/watch?v=${id}`,
    `https://evil.example/?u=https://youtu.be/${id}`,
    "https://www.youtube.com/@somecoach",
    "https://www.youtube.com/playlist?list=PL12345678",
    "https://youtu.be/tooshort",
    `javascript:alert("${id}")`,
  ]) {
    assert.equal(parseYouTubeLink(link), null, String(link))
  }
})

test("only the plan's coach's video is used", () => {
  const rows = [
    { coach_id: "a", youtube_id: id, start_seconds: 5 },
    { coach_id: "b", youtube_id: "bbbbbbbbbbb", start_seconds: 0 },
  ]
  assert.deepEqual(pickVideo(rows, "a"), { id, start: 5 })
  assert.equal(pickVideo(rows, "c"), null)
  assert.equal(pickVideo(undefined, "a"), null)
})
