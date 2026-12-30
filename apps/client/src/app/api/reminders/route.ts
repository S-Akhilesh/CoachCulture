import { connection } from "next/server"

import { reportError } from "@formfit/shared/monitoring/server"
import { remindAboutCheckIns } from "@formfit/shared/push/send"

/**
 * Vercel calls this every day (vercel.json). Anyone can, and nothing comes of it:
 * the database only answers on Sunday and Monday, once per client.
 */
export async function GET(request: Request) {
  await connection()
  // Only the browser tests can choose the time.
  const now = process.env.PUSH_TEST_URL
    ? (new URL(request.url).searchParams.get("now") ?? undefined)
    : undefined
  try {
    await remindAboutCheckIns(now)
    return Response.json({ ok: true })
  } catch (error) {
    reportError("remind about check-ins", error)
    return Response.json({ ok: false }, { status: 500 })
  }
}
