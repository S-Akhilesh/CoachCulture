import "server-only"

import type { ClientInvitation } from "@formfit/shared/supabase/invitation-types"
import { hashInviteToken, isInviteExpired } from "@formfit/shared/supabase/invitations"
import {
  adminCoachIsApproved,
  adminFindInvitationByTokenHash,
  adminMarkInvitationExpired,
} from "@formfit/shared/supabase/provisioning"

/** The invitation behind a link, or why it can't be accepted. */
export async function openInvitation(
  token: string
): Promise<{ invitation: ClientInvitation } | { error: string }> {
  const invitation = await adminFindInvitationByTokenHash(hashInviteToken(token))

  if (!invitation) return { error: "This invitation is invalid." }
  if (invitation.status === "accepted") {
    return { error: "This invitation has already been used." }
  }
  if (invitation.status === "revoked") {
    return { error: "This invitation was revoked." }
  }
  if (invitation.status === "expired" || isInviteExpired(invitation.expires_at)) {
    if (invitation.status === "pending") {
      await adminMarkInvitationExpired(invitation.id)
    }
    return { error: "This invitation has expired. Ask your coach for a new one." }
  }
  if (invitation.status !== "pending") {
    return { error: "This invitation cannot be accepted." }
  }
  // Checked before creating an account that couldn't be linked to anyone.
  if (!(await adminCoachIsApproved(invitation.coach_id))) {
    return { error: "This coach can't take on clients right now. Contact them for help." }
  }
  return { invitation }
}
