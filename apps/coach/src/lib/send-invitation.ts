import "server-only"

import { invitationEmail } from "@formfit/shared/email/invitation"
import { sendEmail } from "@formfit/shared/email/send"
import { CLIENT_INVITE_TTL_DAYS } from "@formfit/shared/supabase/invitations"

import { getClientAppUrl } from "@/lib/app-urls"

/**
 * Emails the link to the client and nobody else. Opening it is what proves the
 * address is theirs, so never return the token or the link to the coach.
 */
export async function sendInvitation(input: {
  token: string
  email: string
  clientName: string
  coachName: string
}) {
  await sendEmail({
    to: input.email,
    ...invitationEmail({
      coachName: input.coachName,
      clientName: input.clientName,
      url: `${getClientAppUrl()}/invite/${input.token}`,
      days: CLIENT_INVITE_TTL_DAYS,
    }),
  })
}
