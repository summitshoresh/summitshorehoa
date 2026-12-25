import "server-only";

const MESSAGES: Record<string, string> = {
  account_exists: "An account with this email address already exists.",
  invitation_exists: "There is already an open invitation for this email address. Create a new link for it instead.",
  invitation_not_open: "This invitation has already been used or revoked.",
  property_exists: "That unit already exists. Choose it from the list.",
  last_super_admin: "The association must keep at least one active admin.",
  cannot_change_own_status: "You cannot deactivate your own account.",
  cannot_delete_self: "You cannot delete your own account.",
  member_has_records: "This account has messages, requests or other records, so it cannot be deleted. Deactivate it instead to remove their access.",
  member_not_found: "This account could not be updated. It may have changed; refresh and try again.",
  recipient_unavailable: "Your message could not be delivered to this member.",
  thread_not_found: "This conversation is not available.",
  message_empty: "Write a message or attach a file.",
  message_limit: "You have sent a lot of messages in the last hour. Please try again later.",
  thread_limit: "You have started many conversations today. Please try again tomorrow.",
  upload_limit: "You have reached today's limit for attached files. Please try again tomorrow.",
  too_many_attachments: "You can attach up to 5 files.",
  attachment_unavailable: "One of the files is no longer available. Attach it again.",
  draft_limit: "You have too many drafts. Delete some first.",
  draft_not_found: "This draft was deleted.",
  announcement_not_found: "This announcement is no longer available.",
  announcement_locked: "This announcement can no longer be changed. Refresh to see its current status.",
  recipients_required: "Choose at least one active member.",
  event_not_found: "This event was cancelled or removed.",
  cannot_block: "Board members and administrators cannot be blocked.",
  message_not_found: "This message is no longer available.",
  already_reported: "You have already reported this message.",
  report_not_open: "This report has already been handled.",
  not_authorized: "You do not have permission to do this.",
};

/** Turns a database error into something readable, without leaking internals. */
export function friendlyError(error: { message: string }, context: string) {
  const known = MESSAGES[error.message];
  if (!known) console.error(`[${context}]`, error);
  return known ?? "Something went wrong. Please try again.";
}
