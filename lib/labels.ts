export const ROLE_LABELS = { homeowner: "Homeowner", board_member: "Board member", super_admin: "Admin" } as const;
export const STATUS_LABELS = { pending: "Pending", in_progress: "In progress", resolved: "Resolved", closed: "Closed" } as const;
export const ANNOUNCEMENT_LABELS = {
  general: "General", emergency: "Emergency", maintenance: "Maintenance", board_communication: "Board", meeting_notice: "Meeting",
} as const;
export const ANNOUNCEMENT_STATUS_LABELS = {
  draft: "Draft", pending_approval: "Waiting for approval", approved: "Approved", rejected: "Changes requested", published: "Published",
} as const;
export const EVENT_LABELS = { meeting: "Meeting", social: "Social", maintenance: "Maintenance", deadline: "Deadline", other: "Other" } as const;
export const DOCUMENT_LABELS = {
  meeting_minutes: "Meeting minutes", policy: "Policy", community_guideline: "Community guideline", financial_report: "Financial report",
  meeting_agenda: "Meeting agenda", important_notice: "Important notice", other: "Other",
} as const;
export const AUDIT_LABELS: Record<string, string> = {
  "property.created": "Added a unit",
  "invitation.created": "Invited a member",
  "invitation.regenerated": "Created a new invitation link",
  "invitation.revoked": "Revoked an invitation",
  "invitation.accepted": "Accepted an invitation",
  "member.updated": "Updated a member",
  "member.deactivated": "Deactivated an account",
  "member.deleted": "Deleted an account",
  "member.reactivated": "Reactivated an account",
  "announcement.submitted": "Submitted an announcement",
  "announcement.published": "Published an announcement",
  "announcement.rejected": "Sent back an announcement",
  "announcement.withdrawn": "Withdrew an announcement",
  "announcement.deleted": "Deleted an announcement",
  "event.created": "Scheduled an event",
  "event.updated": "Changed an event",
  "event.cancelled": "Cancelled an event",
  "message.removed": "Removed a reported message",
  "report.dismissed": "Dismissed a message report",
  "super_admin.bootstrapped": "Set up the portal",
};
