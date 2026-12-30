import "server-only"

const FROM = "CoachCulture <no-reply@coachculture.in>"

type Email = { to: string; subject: string; text: string; html: string }

/**
 * Sends through Resend. Throws if it wasn't accepted. The message never says who
 * it was for, because it ends up in error reports.
 */
export async function sendEmail(email: Email): Promise<void> {
  const key = process.env.RESEND_API_KEY
  if (!key) {
    if (process.env.NODE_ENV === "production") throw new Error("RESEND_API_KEY is not set")
    console.info(`[email not sent: no RESEND_API_KEY]\n${email.subject}\n\n${email.text}`)
    return
  }

  // Only the browser tests set another address (tests/e2e/fake-resend.ts).
  const response = await fetch(process.env.RESEND_API_URL ?? "https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "User-Agent": "CoachCulture",
    },
    body: JSON.stringify({ from: FROM, ...email, to: [email.to] }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) throw new Error(`Resend refused an email (${response.status})`)
}
