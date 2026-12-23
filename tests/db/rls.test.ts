import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asAnon, asUser, createDatabase, createUser } from "./helpers";

const TABLES = [
  "profiles", "properties", "user_invitations", "conversations", "conversation_messages", "announcements",
  "announcement_recipients", "documents", "notifications", "email_delivery_logs", "audit_logs",
  "direct_threads", "direct_thread_participants", "direct_messages", "message_attachments", "member_blocks", "message_reports", "message_drafts", "events",
];

let db: PGlite;
let alice: string, bob: string, board: string, otherBoard: string, admin: string, inactive: string, noProfile: string;
let aliceUnit: string, bobUnit: string, aliceRequest: string, bobRequest: string;

const one = async (sql: string, params: unknown[] = []) =>
  (await db.query<{ id: string }>(`${sql} returning id`, params)).rows[0].id;

const titles = async (uid: string, table: "announcements" | "documents") =>
  asUser(db, uid, async (tx) =>
    (await tx.query<{ title: string }>(`select title from public.${table} order by title`)).rows.map((r) => r.title));

const ids = async (uid: string, table: string) =>
  asUser(db, uid, async (tx) => (await tx.query<{ id: string }>(`select id from public.${table}`)).rows.map((r) => r.id));

beforeAll(async () => {
  db = await createDatabase();
  aliceUnit = await one("insert into public.properties (unit_number) values ('1A')");
  bobUnit = await one("insert into public.properties (unit_number) values ('2B')");
  alice = await createUser(db, "Alice", "homeowner", { propertyId: aliceUnit });
  bob = await createUser(db, "Bob", "homeowner", { propertyId: bobUnit });
  board = await createUser(db, "Board", "board_member");
  otherBoard = await createUser(db, "Otherboard", "board_member");
  admin = await createUser(db, "Admin", "super_admin");
  inactive = await createUser(db, "Inactive", "homeowner", { status: "deactivated" });
  noProfile = await createUser(db, "Noprofile", null);

  const request = "insert into public.conversations (subject, category, description, submitted_by, assigned_to) values ($1, 'other', 'd', $2, $3)";
  aliceRequest = await one(request, ["alice", alice, board]);
  bobRequest = await one(request, ["bob", bob, null]);
  await one(request, ["inactive", inactive, null]);
  for (const [conversation, sender] of [[aliceRequest, alice], [bobRequest, bob]])
    await one("insert into public.conversation_messages (conversation_id, sender_id, body) values ($1, $2, 'hello')", [conversation, sender]);

  const announcement = `insert into public.announcements (title, content, audience, status, created_by, reviewed_by, published_at)
    values ($1, 'c', $2, $3, $4, $5, $6)`;
  await one(announcement, ["everyone", "all_homeowners", "published", board, admin, "2026-01-01"]);
  await one(announcement, ["future", "all_homeowners", "published", admin, admin, "2999-01-01"]);
  await one(announcement, ["draft", "all_homeowners", "draft", board, null, null]);
  const selected = await one(announcement, ["alice only", "selected_homeowners", "published", admin, admin, "2026-01-01"]);
  await one("insert into public.announcement_recipients (announcement_id, user_id) values ($1, $2)", [selected, alice]);

  for (const [title, access, archived] of [["all", "all_members", null], ["archived", "all_members", "2026-01-01"], ["board", "board", null], ["private", "admins", null]])
    await one(`insert into public.documents (title, access_level, archived_at, storage_path, file_name, mime_type, size_bytes, uploaded_by)
      values ($1::text, $2, $3, $1::text, 'f.pdf', 'application/pdf', 1, $4)`, [title, access, archived, admin]);

  for (const user of [alice, bob, inactive])
    await one("insert into public.notifications (user_id, type, title) values ($1, 'alert', 'n')", [user]);
  await one("insert into public.audit_logs (action, entity_type) values ('test', 'test')");
  await one("insert into public.email_delivery_logs (recipient_email, template, dedupe_key) values ('a@example.test', 't', 'k')");
  await one(`insert into public.user_invitations (email, full_name, role, token_hash, expires_at)
    values ('new@example.test', 'New', 'homeowner', repeat('a', 64), now() + interval '1 day')`);
});

describe("baseline", () => {
  it("creates exactly the expected tables, all with RLS enabled", async () => {
    const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(
      "select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'");
    expect(rows.map((r) => r.relname).sort()).toEqual([...TABLES].sort());
    expect(rows.filter((r) => !r.relrowsecurity)).toEqual([]);
  });

  it("grants signed-in users no write access beyond their own name", async () => {
    const { rows } = await db.query(
      `select table_name, privilege_type from information_schema.role_table_grants
       where grantee in ('anon', 'authenticated') and table_schema = 'public' and privilege_type <> 'SELECT'`);
    expect(rows).toEqual([]);
    const columns = await db.query(
      `select table_name, column_name from information_schema.column_privileges
       where grantee in ('anon', 'authenticated') and table_schema = 'public' and privilege_type in ('INSERT', 'UPDATE')`);
    expect(columns.rows).toEqual([{ table_name: "profiles", column_name: "full_name" }]);
  });

  it.each(TABLES)("denies anonymous visitors: %s", async (table) => {
    await expect(asAnon(db, (tx) => tx.query(`select id from public.${table}`))).rejects.toThrow(/permission denied/);
  });

  it.each(TABLES)("shows nothing to deactivated users or users without a profile: %s", async (table) => {
    expect(await ids(inactive, table)).toEqual([]);
    expect(await ids(noProfile, table)).toEqual([]);
  });
});

describe("homeowner isolation", () => {
  it("sees only their own records", async () => {
    expect(await ids(alice, "profiles")).toEqual([alice]);
    expect(await ids(alice, "properties")).toEqual([aliceUnit]);
    expect(await ids(alice, "conversations")).toEqual([aliceRequest]);
    expect(await ids(alice, "conversation_messages")).toHaveLength(1);
    expect(await ids(alice, "notifications")).toHaveLength(1);
  });

  it("cannot reach another homeowner's records by ID", async () => {
    await asUser(db, alice, async (tx) => {
      for (const [table, column, value] of [
        ["profiles", "id", bob], ["properties", "id", bobUnit], ["conversations", "id", bobRequest],
        ["conversation_messages", "conversation_id", bobRequest], ["notifications", "user_id", bob],
      ]) {
        const { rows } = await tx.query(`select id from public.${table} where ${column} = $1`, [value]);
        expect(rows, table).toEqual([]);
      }
    });
  });

  it("cannot read administrative tables", async () => {
    for (const user of [alice, board])
      for (const table of ["user_invitations", "audit_logs", "email_delivery_logs"])
        expect(await ids(user, table), table).toEqual([]);
  });

  it("sees only announcements and documents meant for them", async () => {
    expect(await titles(alice, "announcements")).toEqual(["alice only", "everyone"]);
    expect(await titles(bob, "announcements")).toEqual(["everyone"]);
    expect(await titles(alice, "documents")).toEqual(["all"]);
  });
});

describe("board member and administrator visibility", () => {
  it("limits board members to assigned requests and those homeowners", async () => {
    expect(await ids(board, "conversations")).toEqual([aliceRequest]);
    expect(await ids(board, "conversation_messages")).toHaveLength(1);
    expect((await ids(board, "profiles")).sort()).toEqual([alice, board].sort());
    expect(await ids(board, "properties")).toEqual([aliceUnit]);
    expect(await ids(otherBoard, "conversations")).toEqual([]);
    expect(await ids(otherBoard, "profiles")).toEqual([otherBoard]);
  });

  it("shows board members their own drafts and board documents", async () => {
    expect(await titles(board, "announcements")).toEqual(["draft", "everyone"]);
    expect(await titles(otherBoard, "announcements")).toEqual(["everyone"]);
    expect(await titles(board, "documents")).toEqual(["all", "board"]);
  });

  it("shows administrators everything except invitation token hashes", async () => {
    expect(await ids(admin, "conversations")).toHaveLength(3);
    expect(await ids(admin, "profiles")).toHaveLength(6);
    expect(await titles(admin, "documents")).toHaveLength(4);
    expect(await ids(admin, "user_invitations")).toHaveLength(1);
    await expect(asUser(db, admin, (tx) => tx.query("select token_hash from public.user_invitations"))).rejects.toThrow(/permission denied/);
  });
});

describe("privilege escalation", () => {
  it("rejects direct changes to protected profile columns, including one's own", async () => {
    for (const user of [alice, board])
      for (const change of ["role = 'super_admin'", "status = 'active'", "property_id = null", "email = 'x@example.test'", "email_verified_at = now()"])
        await expect(asUser(db, user, (tx) => tx.query(`update public.profiles set ${change} where id = $1`, [user])), change).rejects.toThrow(/permission denied/);
  });

  it("allows renaming oneself only", async () => {
    const rename = (uid: string, target: string) =>
      asUser(db, uid, async (tx) => (await tx.query("update public.profiles set full_name = 'Alice' where id = $1", [target])).affectedRows);
    expect(await rename(alice, alice)).toBe(1);
    expect(await rename(alice, bob)).toBe(0);
    expect(await rename(inactive, inactive)).toBe(0);
  });

  it("rejects direct inserts", async () => {
    for (const user of [alice, board, admin])
      await expect(asUser(db, user, (tx) =>
        tx.query("insert into public.announcements (title, content, created_by) values ('x', 'x', $1)", [user]))).rejects.toThrow(/permission denied/);
  });
});
