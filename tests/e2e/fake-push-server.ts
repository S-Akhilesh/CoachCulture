import { createServer } from "node:http"

import { FAKE_PUSH, type SentPush } from "./fake-push.ts"

// Started by playwright.config.ts. See fake-push.ts.
const sent: SentPush[] = []
const { hostname, port } = new URL(FAKE_PUSH)

createServer((request, response) => {
  const to = new URL(request.url ?? "/", FAKE_PUSH).searchParams.get("to") ?? ""
  if (request.method !== "POST") {
    return response
      .writeHead(200, { "content-type": "application/json" })
      .end(JSON.stringify(sent.filter((push) => push.to === to)))
  }

  const body: Buffer[] = []
  request.on("data", (chunk) => body.push(chunk))
  request.on("end", () => {
    sent.push({ to, headers: request.headers, body: Buffer.concat(body).toString("base64") })
    response.writeHead(to.endsWith("gone") ? 410 : 201).end()
  })
}).listen(Number(port), hostname)
