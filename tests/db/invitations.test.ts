import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { asService, asUser, createDatabase, createUser, hash } from "./helpers";

let db: PGlite;
let admin: string, invitation: string;
const token = hash("a");

const claim = (value = token) => asService(db, async (tx) => (await tx.query("select * from public.claim_invitation($1)", [value])).rows);
const complete = (user: string, terms = "v1") => asService(db, (tx) => tx.query("select public.complete_invitation($1, $2, $3)", [invitation, user, terms]));
const invite = (email: string, role = "board_member", tokenHash = token) => asUser(db, admin, async (tx) =>
  (await tx.query<{ id: string }>("select public.create_invitation($1, 'New Person', $2, null, $3) as id", [email, role, tokenHash])).rows[0].id);

beforeEach(async () => {
  db = await createDatabase();
  admin = await createUser(db, "Admin", "super_admin");
  invitation = await invite("New@Example.test");
});

describe("invitations", () => {
  it("creates an account using the invitation's own email and role", async () => {
    expect(await claim()).toHaveLength(1);
    const user = await createUser(db, "New", null);
    await expect(complete(user, " ")).rejects.toThrow(/terms_not_accepted/);
    await complete(user);
    const { rows } = await db.query("select full_name, email, role, email_verified_at, terms_version, terms_accepted_at is not null as agreed from public.profiles where id = $1", [user]);
    expect(rows).toEqual([{ full_name: "New Person", email: "new@example.test", role: "board_member", email_verified_at: null, terms_version: "v1", agreed: true }]);
    expect(await claim(), "reuse").toEqual([]);
  });

  it("can be claimed only once at a time, and again after release", async () => {
    expect(await claim()).toHaveLength(1);
    expect(await claim()).toEqual([]);
    await asService(db, (tx) => tx.query("select public.release_invitation($1)", [invitation]));
    expect(await claim()).toHaveLength(1);
  });

  it("rejects unknown, expired and revoked tokens", async () => {
    expect(await claim(hash("f"))).toEqual([]);
    await db.query("update public.user_invitations set expires_at = now() - interval '1 second'");
    expect(await claim()).toEqual([]);
    await db.query("update public.user_invitations set expires_at = now() + interval '1 day'");
    await asUser(db, admin, (tx) => tx.query("select public.revoke_invitation($1)", [invitation]));
    expect(await claim()).toEqual([]);
  });

  it("invalidates the old link when regenerated", async () => {
    await asUser(db, admin, (tx) => tx.query("select public.regenerate_invitation($1, $2)", [invitation, hash("b")]));
    expect(await claim()).toEqual([]);
    expect(await claim(hash("b"))).toHaveLength(1);
  });

  it("cannot complete without a claim, after revocation, or for a different email", async () => {
    const other = await createUser(db, "Other", null);
    const user = await createUser(db, "New", null);
    await expect(complete(user)).rejects.toThrow(/invitation_not_open/);
    await claim();
    await expect(complete(other)).rejects.toThrow(/invitation_email_mismatch/);
    await asUser(db, admin, (tx) => tx.query("select public.revoke_invitation($1)", [invitation]));
    await expect(complete(user)).rejects.toThrow(/invitation_not_open/);
  });

  it("refuses duplicates, existing accounts and super admin invitations", async () => {
    await expect(invite("new@example.test", "homeowner", hash("c"))).rejects.toThrow(/invitation_exists/);
    await expect(invite("admin@example.test", "homeowner", hash("d"))).rejects.toThrow(/account_exists/);
    await expect(invite("boss@example.test", "super_admin", hash("e"))).rejects.toThrow(/check constraint/);
  });
});
