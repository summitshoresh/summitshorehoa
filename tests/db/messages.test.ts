import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { asUser, createDatabase, createUser } from "./helpers";

let db: PGlite;
let alice: string, bob: string, carol: string, board: string, admin: string, inactive: string;

const call = (uid: string, sql: string, params: unknown[] = []) =>
  asUser(db, uid, async (tx) => (await tx.query<Record<string, unknown>>(sql, params)).rows);
const start = async (from: string, to: string, body = "hello", files: string[] = []) =>
  (await call(from, "select public.start_thread($1, 'Subject', $2, $3) as id", [to, body, files]))[0].id as string;
const reply = (from: string, thread: string, body = "reply", files: string[] = []) =>
  call(from, "select public.reply_to_thread($1, $2, $3)", [thread, body, files]);
const messages = (uid: string) => call(uid, "select id, body from public.direct_messages order by created_at");
const unread = async (uid: string) => Number((await call(uid, "select public.unread_thread_count() as n"))[0].n);
const block = (uid: string, target: string, value = true) => call(uid, "select public.set_member_block($1, $2)", [target, value]);
const file = async (uid: string, verified = true) => {
  const [{ id }] = await call(uid, "select public.reserve_attachment($1, 'a.png', 'image/png', 10) as id", [`${uid}/${crypto.randomUUID()}`]);
  if (verified) await db.query("update public.message_attachments set verified_at = now() where id = $1", [id]);
  return id as string;
};
const attachments = (uid: string) => call(uid, "select id from public.message_attachments");

beforeEach(async () => {
  db = await createDatabase();
  alice = await createUser(db, "Alice", "homeowner");
  bob = await createUser(db, "Bob", "homeowner");
  carol = await createUser(db, "Carol", "homeowner");
  board = await createUser(db, "Board", "board_member");
  admin = await createUser(db, "Admin", "super_admin");
  inactive = await createUser(db, "Inactive", "homeowner", { status: "deactivated" });
});

describe("private messages", () => {
  it("are visible to the two participants only, not to staff", async () => {
    const thread = await start(alice, bob);
    await reply(bob, thread);
    for (const user of [alice, bob]) expect(await messages(user)).toHaveLength(2);
    for (const user of [carol, board, admin, inactive]) {
      expect(await messages(user)).toEqual([]);
      expect(await call(user, "select id from public.direct_threads")).toEqual([]);
    }
    for (const user of [carol, board, admin]) {
      expect(await call(user, "select * from public.get_thread($1)", [thread])).toEqual([]);
      await expect(reply(user, thread)).rejects.toThrow(/thread_not_found/);
    }
  });

  it("track unread state per person", async () => {
    const thread = await start(alice, bob);
    expect([await unread(alice), await unread(bob)]).toEqual([0, 1]);
    expect(await call(bob, "select other_name, preview, unread from public.mailbox_threads('inbox', '', false, 20, 0)")).toEqual([{ other_name: "Alice", preview: "hello", unread: true }]);
    await call(carol, "select public.mark_thread_read($1)", [thread]);
    expect(await unread(bob)).toBe(1);
    await call(bob, "select public.mark_thread_read($1)", [thread]);
    expect(await unread(bob)).toBe(0);
  });

  it("cannot be sent to oneself, inactive members, or empty; inactive members cannot send", async () => {
    await expect(start(alice, alice)).rejects.toThrow(/recipient_unavailable/);
    await expect(start(alice, inactive)).rejects.toThrow(/recipient_unavailable/);
    await expect(start(alice, bob, "  ")).rejects.toThrow(/message_empty/);
    await expect(start(inactive, alice)).rejects.toThrow(/not_authorized/);
    expect((await db.query("select id from public.direct_threads")).rows).toEqual([]);
  });

  it("limit how much one member can send", async () => {
    await db.query("insert into public.direct_threads (subject, created_by) select 's', $1 from generate_series(1, 20)", [alice]);
    await expect(start(alice, bob)).rejects.toThrow(/thread_limit/);
    const thread = await start(bob, alice);
    await db.query("insert into public.direct_messages (thread_id, sender_id, body) select $1, $2, 'x' from generate_series(1, 100)", [thread, alice]);
    await expect(reply(alice, thread)).rejects.toThrow(/message_limit/);
  });

  it("directory shows active members' names, roles and photos only", async () => {
    const rows = await call(alice, "select * from public.member_directory()");
    expect(rows.map((row) => row.full_name)).toEqual(["Admin", "Board", "Bob", "Carol"]);
    expect(Object.keys(rows[0]).sort()).toEqual(["full_name", "id", "photo_id", "role"]);
    await expect(call(inactive, "select * from public.member_directory()")).rejects.toThrow(/not_authorized/);
  });
});

describe("mailbox", () => {
  const folder = async (uid: string, name: string, query = "", unreadOnly = false) =>
    (await call(uid, "select id from public.mailbox_threads($1, $2, $3, 20, 0)", [name, query, unreadOnly])).map((row) => row.id);
  const change = (uid: string, thread: string, value: string) => call(uid, "select public.change_thread($1, $2)", [thread, value]);

  it("files a new conversation under Sent for one person and Inbox for the other", async () => {
    const thread = await start(alice, bob);
    expect([await folder(alice, "inbox"), await folder(alice, "sent")]).toEqual([[], [thread]]);
    expect([await folder(bob, "inbox"), await folder(bob, "sent")]).toEqual([[thread], []]);
    await reply(bob, thread);
    expect([await folder(alice, "inbox"), await folder(bob, "sent")]).toEqual([[thread], [thread]]);
    for (const name of ["inbox", "sent", "flagged", "archive", "trash", "nonsense"]) expect(await folder(admin, name)).toEqual([]);
  });

  it("archives, deletes, flags and restores one person's copy only", async () => {
    const thread = await start(alice, bob);
    await change(bob, thread, "archive");
    expect([await folder(bob, "inbox"), await folder(bob, "archive"), await unread(bob)]).toEqual([[], [thread], 0]);
    await change(bob, thread, "flag");
    await change(bob, thread, "trash");
    expect([await folder(bob, "archive"), await folder(bob, "flagged"), await folder(bob, "trash")]).toEqual([[], [], [thread]]);
    expect(await folder(alice, "sent")).toEqual([thread]);
    await change(bob, thread, "restore");
    expect([await folder(bob, "inbox"), await folder(bob, "flagged"), await folder(bob, "trash")]).toEqual([[thread], [thread], []]);
    await expect(change(carol, thread, "trash")).rejects.toThrow(/thread_not_found/);
    await expect(change(bob, thread, "explode")).rejects.toThrow(/unknown_change/);
  });

  it("returns a deleted conversation to the inbox when a new message arrives", async () => {
    const thread = await start(alice, bob);
    await change(bob, thread, "trash");
    await reply(alice, thread);
    expect([await folder(bob, "inbox"), await folder(bob, "trash")]).toEqual([[thread], []]);
  });

  it("marks unread, filters unread and searches message text", async () => {
    const thread = await start(alice, bob, "the fence is loose");
    await call(bob, "select public.mark_thread_read($1)", [thread]);
    expect(await folder(bob, "inbox", "", true)).toEqual([]);
    await change(bob, thread, "unread");
    expect(await folder(bob, "inbox", "", true)).toEqual([thread]);
    expect([await folder(bob, "inbox", "FENCE"), await folder(bob, "inbox", "%")]).toEqual([[thread], []]);
  });

  it("keeps drafts private to their author", async () => {
    const save = async (uid: string, id: string | null, text: string) =>
      (await call(uid, "select public.save_draft($1, $2, 's', $3) as id", [id, bob, text]))[0].id as string;
    const drafts = (uid: string) => call(uid, "select body from public.message_drafts");
    const id = await save(alice, null, "one");
    expect(await save(alice, id, "two")).toBe(id);
    expect(await drafts(alice)).toEqual([{ body: "two" }]);
    for (const user of [bob, admin, inactive]) expect(await drafts(user)).toEqual([]);
    await expect(save(bob, id, "hijack")).rejects.toThrow(/draft_not_found/);
    await call(bob, "select public.delete_draft($1)", [id]);
    expect(await drafts(alice)).toHaveLength(1);
    await call(alice, "select public.delete_draft($1)", [id]);
    expect(await drafts(alice)).toEqual([]);
  });
});

describe("blocking", () => {
  it("stops messages both ways between homeowners, until undone", async () => {
    const thread = await start(alice, bob);
    await block(bob, alice);
    await expect(reply(alice, thread)).rejects.toThrow(/recipient_unavailable/);
    await expect(reply(bob, thread)).rejects.toThrow(/recipient_unavailable/);
    await expect(start(alice, bob)).rejects.toThrow(/recipient_unavailable/);
    expect(await call(alice, "select id from public.member_blocks")).toEqual([]);
    await block(alice, bob, false);
    await expect(reply(alice, thread), "only the blocker can undo it").rejects.toThrow(/recipient_unavailable/);
    await block(bob, alice, false);
    await reply(alice, thread);
  });

  it("cannot be used against or by staff", async () => {
    await expect(block(alice, board)).rejects.toThrow(/cannot_block/);
    await expect(block(admin, alice)).rejects.toThrow(/cannot_block/);
  });
});

describe("attachments", () => {
  it("can be opened by participants only", async () => {
    await start(alice, bob, "", [await file(alice)]);
    for (const user of [alice, bob]) expect(await attachments(user)).toHaveLength(1);
    for (const user of [carol, board, admin, inactive]) expect(await attachments(user)).toEqual([]);
  });

  it("must be one's own, checked, unused and at most five", async () => {
    const used = await file(alice);
    const thread = await start(alice, bob, "x", [used]);
    for (const id of [await file(bob), await file(alice, false), used])
      await expect(reply(alice, thread, "x", [id])).rejects.toThrow(/attachment_unavailable/);
    const six = await Promise.all(Array.from({ length: 6 }, () => file(alice)));
    await expect(reply(alice, thread, "x", six)).rejects.toThrow(/too_many_attachments/);
    expect(await messages(alice)).toHaveLength(1);
  });

  it("cannot be reserved in another member's folder or marked as checked by a member", async () => {
    await expect(call(alice, "select public.reserve_attachment($1, 'a', 'image/png', 1)", [`${bob}/x`])).rejects.toThrow(/not_authorized/);
    await expect(call(alice, "update public.message_attachments set verified_at = now()")).rejects.toThrow(/permission denied/);
  });
});

describe("reporting", () => {
  it("lets an administrator see the reported message only, and remove it", async () => {
    const thread = await start(alice, bob, "rude", [await file(alice)]);
    await reply(bob, thread, "private");
    const id = (await messages(bob)).find((row) => row.body === "rude")!.id;
    for (const user of [alice, carol, admin])
      await expect(call(user, "select public.report_message($1, 'r')", [id])).rejects.toThrow(/message_not_found/);
    await call(bob, "select public.report_message($1, 'Insulting')", [id]);
    await expect(call(bob, "select public.report_message($1, 'again')", [id])).rejects.toThrow(/already_reported/);

    expect((await messages(admin)).map((row) => row.body)).toEqual(["rude"]);
    expect(await attachments(admin)).toHaveLength(1);
    expect(await messages(board)).toEqual([]);
    for (const user of [bob, board]) await expect(call(user, "select * from public.open_reports()")).rejects.toThrow(/not_authorized/);

    const [report] = await call(admin, "select * from public.open_reports()");
    expect(report).toMatchObject({ reason: "Insulting", message_body: "rude", sender_name: "Alice", reporter_name: "Bob" });
    await expect(call(bob, "select public.resolve_report($1, true)", [report.id])).rejects.toThrow(/not_authorized/);
    await call(admin, "select public.resolve_report($1, true)", [report.id]);
    expect((await messages(bob)).map((row) => row.body).sort()).toEqual(["", "private"]);
    expect([await attachments(alice), await attachments(bob)]).toEqual([[], []]);
    expect(await call(admin, "select * from public.open_reports()")).toEqual([]);
    expect((await db.query("select action from public.audit_logs")).rows).toEqual([{ action: "message.removed" }]);
  });
});
