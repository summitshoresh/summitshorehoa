import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { MemberFilters } from "@/lib/validations";
import { countOf, unwrap } from "./unwrap";

export const PAGE_SIZE = 20;
const HISTORY_LIMIT = 20;

export async function searchMembers({ q, role, status, page }: MemberFilters) {
  const db = await createClient();
  const rows = unwrap(await db.rpc("search_members", {
    p_query: q,
    p_role: role === "all" ? null : role,
    p_status: status === "all" ? null : status,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  }));
  return { rows, total: rows[0]?.total_count ?? 0 };
}

export async function openInvitations() {
  const db = await createClient();
  const rows = unwrap(await db
    .from("user_invitations")
    .select("id, email, full_name, role, expires_at, property:properties(unit_number)")
    .is("accepted_at", null)
    .is("revoked_at", null)
    .order("created_at", { ascending: false }));
  const now = Date.now();
  return rows.map((row) => ({ ...row, expired: Date.parse(row.expires_at) <= now }));
}

export async function listProperties() {
  const db = await createClient();
  return unwrap(await db.from("properties").select("id, unit_number").order("unit_number"));
}

export async function getMember(id: string) {
  const db = await createClient();
  const [member, history] = await Promise.all([
    db.from("profiles").select("id, full_name, email, role, status, property_id, email_verified_at, terms_accepted_at, created_at").eq("id", id).maybeSingle(),
    db.from("conversations").select("id, reference_number, subject, status, updated_at", { count: "exact" })
      .eq("submitted_by", id).order("updated_at", { ascending: false }).limit(HISTORY_LIMIT),
  ]);
  if (member.error) throw new Error(`Could not load member: ${member.error.message}`);
  return member.data && { ...member.data, conversations: unwrap(history), conversationCount: countOf(history) };
}
