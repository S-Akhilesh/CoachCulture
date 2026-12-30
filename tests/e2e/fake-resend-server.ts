import { createServer } from "node:http"

import { FAKE_RESEND, type SentEmail } from "./fake-resend.ts"

// Started by playwright.config.ts. See fake-resend.ts.
const sent: SentEmail[] = []
const { hostname, port } = new URL(FAKE_RESEND)

createServer((request, response) => {
  const reply = (status: number, body: unknown) =>
    response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body))
  const url = new URL(request.url ?? "/", FAKE_RESEND)
  if (request.method !== "POST") {
    return reply(200, sent.filter(({ to }) => to.includes(url.searchParams.get("to") ?? "")))
  }

  let body = ""
  request.on("data", (chunk) => (body += chunk))
  request.on("end", () => {
    if (request.headers.authorization !== "Bearer e2e") return reply(401, {})
    const email = JSON.parse(body) as SentEmail
    if (email.to[0].startsWith("bounce")) return reply(422, {})
    sent.push(email)
    reply(200, { id: String(sent.length) })
  })
}).listen(Number(port), hostname)
