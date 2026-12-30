import { createHash } from "node:crypto"
import { createServer } from "node:http"

// Started by playwright.config.ts. See fake-google.ts.
createServer((request, response) => {
  const reply = (body: object) =>
    response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body))
  let body = ""
  request.on("data", (chunk) => (body += chunk))
  request.on("end", () => {
    if (request.url?.endsWith("/token")) {
      const code = new URLSearchParams(body).get("code")
      return reply({ access_token: code, token_type: "bearer", expires_in: 3600 })
    }
    if (request.url?.endsWith("/userinfo")) {
      const token = request.headers.authorization?.split(" ")[1] ?? ""
      const { email, name } = JSON.parse(Buffer.from(token, "base64url").toString())
      const sub = createHash("sha256").update(email).digest("hex")
      return reply({ sub, email, name, email_verified: true })
    }
    reply({})
  })
  // From inside Supabase's container, so not only on localhost.
}).listen(3998, "0.0.0.0")
