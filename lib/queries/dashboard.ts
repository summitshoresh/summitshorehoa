import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ConversationStatus } from "@/types/database";
import { countOf, unwrap } from "./unwrap";

// These queries run as the signed-in user, so RLS decides what each person sees.

type Client = Awaited<ReturnType<typeof createClient>>;
const RECENT = 5;
const OPEN: ConversationStatus[] = ["pending", "in_progress"];
const head = { count: "exact", head: true } as const;

const recentConversations = (db: Client) =>
  db.from("conversations").select("id, reference_number, subject, status, updated_at").order("updated_at", { ascending: false }).limit(RECENT);

export async function homeownerDashboard(userId: string) {
  const db = await createClient();
  const [announcements, unread, open, conversations, documents] = await Promise.all([
    db.from("announcements").select("id, title, category, published_at").eq("status", "published").order("published_at", { ascending: false }).limit(RECENT),
    db.from("notifications").select("id, title, link_path, created_at", { count: "exact" }).is("read_at", null).order("created_at", { ascending: false }).limit(RECENT),
    db.from("conversations").select("id", head).eq("submitted_by", userId).in("status", OPEN),
    recentConversations(db).eq("submitted_by", userId),
    db.from("documents").select("id, title, category, created_at").order("created_at", { ascending: false }).limit(RECENT),
  ]);
  return {
    announcements: unwrap(announcements),
    notifications: unwrap(unread),
    unreadCount: countOf(unread),
    openRequests: countOf(open),
    conversations: unwrap(conversations),
    documents: unwrap(documents),
  };
}

export async function boardDashboard(userId: string) {
  const db = await createClient();
  const assigned = () => db.from("conversations").select("id", head).eq("assigned_to", userId);
  const [homeowners, pending, inProgress, messages, drafts, activity] = await Promise.all([
    db.rpc("active_homeowner_count"),
    assigned().eq("status", "pending"),
    assigned().eq("status", "in_progress"),
    db.from("conversation_messages")
      .select("id, body, created_at, sender:profiles!conversation_messages_sender_id_fkey(full_name), conversation:conversations!inner(reference_number)")
      .eq("conversation.assigned_to", userId).neq("sender_id", userId).order("created_at", { ascending: false }).limit(RECENT),
    db.from("announcements").select("id, title, updated_at", { count: "exact" }).eq("created_by", userId).eq("status", "draft").order("updated_at", { ascending: false }).limit(RECENT),
    recentConversations(db).eq("assigned_to", userId),
  ]);
  return {
    homeowners: unwrap(homeowners),
    pending: countOf(pending),
    inProgress: countOf(inProgress),
    messages: unwrap(messages),
    drafts: unwrap(drafts),
    draftCount: countOf(drafts),
    activity: unwrap(activity),
  };
}

export async function adminDashboard() {
  const db = await createClient();
  const [homeowners, board, announcements, approvals, open, activity] = await Promise.all([
    db.rpc("active_homeowner_count"),
    db.from("profiles").select("id", head).eq("role", "board_member").eq("status", "active"),
    db.from("announcements").select("id", head),
    db.from("announcements").select("id", head).eq("status", "pending_approval"),
    db.from("conversations").select("id", head).in("status", OPEN),
    db.from("audit_logs").select("id, actor_name, action, created_at").order("created_at", { ascending: false }).limit(8),
  ]);
  return {
    homeowners: unwrap(homeowners),
    boardMembers: countOf(board),
    announcements: countOf(announcements),
    approvals: countOf(approvals),
    openRequests: countOf(open),
    activity: unwrap(activity),
  };
}
