/** Stands in for Resend and keeps what it was sent. Anything to bounce@ is refused. */
export const FAKE_RESEND = "http://127.0.0.1:3997"

export type SentEmail = { from: string; to: string[]; subject: string; text: string; html: string }

export async function emailsTo(address: string): Promise<SentEmail[]> {
  return (await fetch(`${FAKE_RESEND}/sent?to=${encodeURIComponent(address)}`)).json()
}

export const linkIn = ({ text }: SentEmail) => text.match(/https?:\/\/\S+/)![0]
