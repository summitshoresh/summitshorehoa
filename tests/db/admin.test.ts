import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { asAnon, asService, asUser, createDatabase, createUser, hash } from "./helpers";

let db: PGlite;
let admin: string, board: string, owner: string;

beforeEach(async () => {
  db = await createDatabase();
  admin = await createUser(db, "Admin", "super_admin");
  board = await createUser(db, "Board", "board_member");
  owner = await createUser(db, "Owner", "homeowner");
});

const ADMIN_CALLS: [string, (id: string) => [string, unknown[]]][] = [
  ["create_property", () => ["select public.create_property('9Z')", []]],
  ["create_invitation", () => ["select public.create_invitation('n@example.test', 'N', 'homeowner', null, $1)", [hash("a")]]],
  ["regenerate_invitation", (id) => ["select public.regenerate_invitation($1, $2)", [id, hash("b")]]],
  ["revoke_invitation", (id) => ["select public.revoke_invitation($1)", [id]]],
  ["update_member", (id) => ["select public.update_member($1, 'Me', 'super_admin', null)", [id]]],
  ["set_member_status", (id) => ["select public.set_member_status($1, 'deactivated')", [id]]],
];

describe("administrative functions", () => {
  it("reject everyone who is not a super admin", async () => {
    for (const [name, build] of ADMIN_CALLS) {
      for (const user of [owner, board])
        await expect(asUser(db, user, (tx) => tx.query(...build(user))), name).rejects.toThrow(/not_authorized/);
      await expect(asAnon(db, (tx) => tx.query(...build(owner))), name).rejects.toThrow(/permission denied/);
    }
  });

  it("server-only functions cannot be called by any signed-in user", async () => {
    for (const call of [
      `public.claim_invitation('${hash("a")}')`, `public.release_invitation('${owner}')`,
      `public.complete_invitation('${owner}', '${owner}', 'v1')`, `public.bootstrap_super_admin('${owner}', 'X')`,
      "private.write_audit('x', 'x', null)", `private.release_assignments('${owner}')`,
    ])
      await expect(asUser(db, admin, (tx) => tx.query(`select ${call}`)), call).rejects.toThrow(/permission denied/);
  });

  it("only staff can read the homeowner count", async () => {
    const count = (uid: string) => asUser(db, uid, async (tx) => (await tx.query<{ n: number }>("select public.active_homeowner_count()::int as n")).rows[0].n);
    expect(await count(board)).toBe(1);
    await expect(count(owner)).rejects.toThrow(/not_authorized/);
  });

  it("updates a member and records it", async () => {
    await asUser(db, admin, (tx) => tx.query("select public.update_member($1, 'Renamed', 'board_member', null)", [owner]));
    const { rows } = await db.query("select actor_id, actor_name, action from public.audit_logs");
    expect(rows).toEqual([{ actor_id: admin, actor_name: "Admin", action: "member.updated" }]);
  });

  it("returns open requests to the queue when a board member is deactivated", async () => {
    await db.query("insert into public.conversations (subject, category, description, submitted_by, assigned_to) values ('s', 'other', 'd', $1, $2)", [owner, board]);
    await asUser(db, admin, (tx) => tx.query("select public.set_member_status($1, 'deactivated')", [board]));
    expect((await db.query("select assigned_to from public.conversations")).rows).toEqual([{ assigned_to: null }]);
  });

  it("always keeps one active super admin", async () => {
    await expect(asUser(db, admin, (tx) => tx.query("select public.update_member($1, 'Admin', 'homeowner', null)", [admin]))).rejects.toThrow(/last_super_admin/);
    await expect(asUser(db, admin, (tx) => tx.query("select public.set_member_status($1, 'deactivated')", [admin]))).rejects.toThrow(/cannot_change_own_status/);
    await expect(db.query("delete from auth.users where id = $1", [admin])).rejects.toThrow(/last_super_admin/);
    await createUser(db, "Second", "super_admin");
    await asUser(db, admin, (tx) => tx.query("select public.update_member($1, 'Admin', 'homeowner', null)", [admin]));
  });

  it("search respects RLS, filters and wildcard characters", async () => {
    const search = (uid: string, q: string) => asUser(db, uid, async (tx) =>
      (await tx.query<{ full_name: string; total_count: number }>("select * from public.search_members($1, null, null, 20, 0)", [q])).rows);
    expect(await search(admin, "")).toHaveLength(3);
    expect((await search(admin, "OWN")).map((r) => r.full_name)).toEqual(["Owner"]);
    expect(await search(admin, "%")).toHaveLength(0);
    expect((await search(owner, "")).map((r) => r.full_name)).toEqual(["Owner"]);
  });

  it("audit log cannot be altered, even with the secret key", async () => {
    await db.query("insert into public.audit_logs (action, entity_type) values ('a', 'b')");
    for (const sql of ["update public.audit_logs set action = 'z'", "delete from public.audit_logs", "truncate public.audit_logs"])
      await expect(asService(db, (tx) => tx.query(sql)), sql).rejects.toThrow(/append_only/);
  });

  it("bootstraps a super admin only once", async () => {
    await expect(asService(db, (tx) => tx.query("select public.bootstrap_super_admin($1, 'X')", [owner]))).rejects.toThrow(/super_admin_exists/);
    const fresh = await createDatabase();
    const first = await createUser(fresh, "First", null);
    await asService(fresh, (tx) => tx.query("select public.bootstrap_super_admin($1, 'First')", [first]));
    expect((await fresh.query("select role from public.profiles")).rows).toEqual([{ role: "super_admin" }]);
  });
});
