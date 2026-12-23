export const FOLDERS = ["inbox", "flagged", "sent", "drafts", "archive", "trash"] as const;
export type Folder = (typeof FOLDERS)[number];
export const FOLDER_LABELS: Record<Folder, string> = {
  inbox: "Inbox", flagged: "Flagged", sent: "Sent", drafts: "Drafts", archive: "Archive", trash: "Trash",
};

export type MailView = { folder: Folder; q: string; unread: boolean; page: number };

/** Link to a list, or to a conversation that keeps the same list beside it. */
export function mailHref(view: Partial<MailView>, threadId?: string) {
  const params = new URLSearchParams();
  if (view.folder && view.folder !== "inbox") params.set("folder", view.folder);
  if (view.q) params.set("q", view.q);
  if (view.unread) params.set("unread", "1");
  if (view.page && view.page > 1) params.set("page", String(view.page));
  const query = params.toString();
  return `/messages${threadId ? `/${threadId}` : ""}${query ? `?${query}` : ""}`;
}

const HEADER = "---------- Forwarded message ----------";
const MAX_BODY = 10_000;
export const forwardSubject = (subject: string) => (/^fwd:/i.test(subject) ? subject : `Fwd: ${subject}`).slice(0, 200);
export function forwardBody({ from, date, subject, body }: { from: string; date: string; subject: string; body: string }) {
  return `\n\n${HEADER}\nFrom: ${from}\nDate: ${date}\nSubject: ${subject}\n\n${body}`.slice(0, MAX_BODY);
}
