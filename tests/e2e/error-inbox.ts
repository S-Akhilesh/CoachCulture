import { type Server, createServer } from "node:http"

export const ERROR_INBOX = "127.0.0.1:3999"

export type Report = {
  tags: Record<string, string>
  exception: { values: { type: string; value: string }[] }
}

/** Stands in for Sentry and keeps every request it receives, as sent. */
export async function openErrorInbox() {
  const received: string[] = []
  const server: Server = createServer((request, response) => {
    let body = ""
    request.on("data", (chunk) => (body += chunk))
    request.on("end", () => {
      if (body) received.push(body)
      response.writeHead(200, { "access-control-allow-origin": "*" }).end("{}")
    })
  })
  const [host, port] = ERROR_INBOX.split(":")
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject)
    server.listen(Number(port), host, resolve)
  })

  return {
    /** The reports whose message contains the text, each with its raw request. */
    find: (text: string) =>
      received
        // A request is three lines of JSON: envelope, item header, report.
        .map((raw) => ({ raw, report: JSON.parse(raw.split("\n")[2]) as Report }))
        .filter(({ report }) => report.exception.values[0].value.includes(text)),
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve())
        server.closeAllConnections()
      }),
  }
}
