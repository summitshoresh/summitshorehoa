import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { asUser, createDatabase, createUser } from "./helpers";

let db: PGlite;
let alice: string, bob: string, board: string, admin: string, inactive: string;

const call = (uid: string, sql: string, params: unknown[] = []) =>
  asUser(db, uid, async (tx) => (await tx.query<Record<string, unknown>>(sql, params)).rows);
const draft = async (uid: string, { id = null as string | null, recipients = [] as string[], category = "general" } = {}) =>
  (await call(uid, "select public.save_announcement($1, 'Pool closed', 'Details', $2, $3, $4) as id",
    [id, category, recipients.length ? "selected_homeowners" : "all_homeowners", recipients]))[0].id as string;
const act = (uid: string, name: string, id: string) => call(uid, `select public.${name}_announcement($1)`, [id]);
const reject = (uid: string, id: string) => call(uid, "select public.reject_announcement($1, 'Add a date')", [id]);
const inbox = async (uid: string) => (await call(uid, "select title from public.notifications order by created_at, title")).map((row) => row.title);
const badge = async (uid: string) => Number((await call(uid, "select public.new_notification_count() as n"))[0].n);
const visible = async (uid: string, table: string) => (await call(uid, `select id from public.${table}`)).map((row) => row.id);
const event = async (uid: string, { id = null as string | null, notify = true, ends = "2027-01-05T20:00" } = {}) =>
  (await call(uid, "select public.save_event($1, 'Annual meeting', '', 'Clubhouse', 'meeting', '2027-01-05T18:30', $2, false, $3) as id", [id, ends, notify]))[0].id as string;

beforeEach(async () => {
  db = await createDatabase();
  alice = await createUser(db, "Alice", "homeowner");
  bob = await createUser(db, "Bob", "homeowner");
  board = await createUser(db, "Board", "board_member");
  admin = await createUser(db, "Admin", "super_admin");
  inactive = await createUser(db, "Inactive", "homeowner", { status: "deactivated" });
});

describe("announcements", () => {
  it("are published by an administrator and notify every other active member", async () => {
    const id = await draft(admin);
    expect(await visible(alice, "announcements")).toEqual([]);
    await act(admin, "publish", id);
    for (const user of [alice, bob, board]) {
      expect(await visible(user, "announcements")).toEqual([id]);
      expect(await inbox(user)).toEqual(["Pool closed"]);
    }
    expect(await inbox(admin)).toEqual([]);
    expect((await db.query("select 1 from public.notifications where user_id = $1", [inactive])).rows).toEqual([]);
    await expect(act(admin, "publish", id), "twice").rejects.toThrow(/announcement_locked/);
  });

  it("reach only the selected members", async () => {
    const id = await draft(admin, { recipients: [alice, inactive] });
    await act(admin, "publish", id);
    expect([await visible(alice, "announcements"), await visible(bob, "announcements")]).toEqual([[id], []]);
    expect([await inbox(alice), await inbox(bob)]).toEqual([["Pool closed"], []]);
    await expect(draft(admin, { recipients: [inactive] })).rejects.toThrow(/recipients_required/);
  });

  it("show their recipients only to the author and administrators", async () => {
    const id = await draft(admin, { recipients: [alice] });
    const recipients = async (uid: string) => (await call(uid, "select public.announcement_recipient_ids($1) as ids", [id]))[0].ids;
    expect([await recipients(admin), await recipients(board)]).toEqual([[alice], []]);
    await expect(recipients(alice)).rejects.toThrow(/not_authorized/);
  });

  it("from board members need approval", async () => {
    const id = await draft(board);
    for (const user of [board, alice]) await expect(act(user, "publish", id)).rejects.toThrow(/not_authorized/);
    await act(board, "submit", id);
    expect(await inbox(admin)).toEqual(["Announcement waiting for approval"]);
    await expect(draft(board, { id }), "locked during review").rejects.toThrow(/announcement_locked/);
    await expect(reject(board, id)).rejects.toThrow(/not_authorized/);
    await reject(admin, id);
    expect(await inbox(board)).toEqual(["Announcement needs changes"]);
    await draft(board, { id });
    await act(board, "submit", id);
    await act(admin, "publish", id);
    expect(await visible(alice, "announcements")).toEqual([id]);
  });

  it("cannot be written, changed or removed by others", async () => {
    await expect(draft(alice)).rejects.toThrow(/not_authorized/);
    const id = await draft(admin);
    await expect(draft(board, { id })).rejects.toThrow(/announcement_not_found/);
    for (const name of ["submit", "delete"]) await expect(act(board, name, id)).rejects.toThrow(/announcement_not_found/);
    for (const name of ["submit", "delete", "publish", "withdraw"]) await expect(act(alice, name, id)).rejects.toThrow(/not_authorized/);
  });

  it("can be withdrawn, which clears their notifications", async () => {
    const id = await draft(admin, { category: "emergency" });
    await act(admin, "publish", id);
    expect(await call(alice, "select type from public.notifications")).toEqual([{ type: "alert" }]);
    await act(admin, "withdraw", id);
    expect([await visible(alice, "announcements"), await inbox(alice)]).toEqual([[], []]);
  });
});

describe("events", () => {
  it("are scheduled by administrators only and notify everyone else", async () => {
    for (const user of [alice, board, inactive]) await expect(event(user)).rejects.toThrow(/not_authorized/);
    const id = await event(admin);
    expect(await visible(alice, "events")).toEqual([id]);
    expect(await visible(inactive, "events")).toEqual([]);
    expect(await call(bob, "select type, title, body, link_path from public.notifications")).toEqual([
      { type: "event", title: "New event: Annual meeting", body: "Tuesday, January 5 at 6:30 PM, Clubhouse", link_path: `/calendar?event=${id}` },
    ]);
    expect(await inbox(admin)).toEqual([]);
  });

  it("can be changed quietly or with a notification, and cancelled", async () => {
    const id = await event(admin);
    await event(admin, { id, notify: false });
    expect(await inbox(alice)).toHaveLength(1);
    await event(admin, { id });
    expect(await inbox(alice)).toHaveLength(2);
    await expect(call(alice, "select public.cancel_event($1, true)", [id])).rejects.toThrow(/not_authorized/);
    await call(admin, "select public.cancel_event($1, true)", [id]);
    expect(await inbox(alice)).toEqual(["Event cancelled: Annual meeting"]);
    expect(await visible(alice, "events")).toEqual([]);
    await expect(event(admin, { id })).rejects.toThrow(/event_not_found/);
  });

  it("cannot end before they start", async () => {
    await expect(event(admin, { ends: "2027-01-05T18:00" })).rejects.toThrow(/check constraint/);
  });
});

describe("notification bell", () => {
  it("counts only what arrived since it was last opened, per member", async () => {
    await event(admin);
    await event(admin);
    expect([await badge(alice), await badge(bob), await badge(admin)]).toEqual([2, 2, 0]);
    await call(alice, "select public.mark_notifications_seen()");
    expect([await badge(alice), await badge(bob)]).toEqual([0, 2]);
    await event(admin);
    expect([await badge(alice), await badge(bob)]).toEqual([1, 3]);
    expect(await inbox(alice), "opening the bell keeps the list").toHaveLength(3);
  });

  it("marks only one's own notifications as read", async () => {
    await event(admin);
    const [{ id }] = await call(alice, "select id from public.notifications");
    await call(bob, "select public.mark_notifications_read($1)", [id]);
    const readCount = async () => (await db.query("select 1 from public.notifications where read_at is not null")).rows.length;
    expect(await readCount()).toBe(0);
    await call(alice, "select public.mark_notifications_read(null)");
    expect(await readCount()).toBe(1);
  });
});

describe("profile photos", () => {
  const photo = "00000000-0000-4000-8000-000000000001";
  const set = async (uid: string, id: string | null) => (await call(uid, "select public.set_profile_photo($1) as old", [id]))[0].old;
  const current = async (uid: string) => (await call(uid, "select public.is_current_photo($1, $2) as ok", [alice, photo]))[0].ok;

  it("are changed only by their owner and seen only by active members", async () => {
    expect(await set(alice, photo)).toBeNull();
    expect((await db.query("select full_name from public.profiles where photo_id is not null")).rows).toEqual([{ full_name: "Alice" }]);
    expect([await current(bob), await current(inactive)]).toEqual([true, false]);
    await expect(call(bob, "update public.profiles set photo_id = null where id = $1", [bob])).rejects.toThrow(/permission denied/);
    await expect(set(inactive, photo)).rejects.toThrow(/not_authorized/);
    expect((await call(bob, "select photo_id from public.member_directory() where id = $1", [alice]))[0].photo_id).toBe(photo);
    expect(await set(alice, null)).toBe(photo);
    expect(await current(bob)).toBe(false);
  });
});
