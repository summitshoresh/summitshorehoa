import { describe, expect, it } from "vitest";
import { safePath } from "@/lib/auth/safe-path";
import { createToken, hashToken, isToken } from "@/lib/auth/tokens";
import { homePath, navigationFor } from "@/lib/permissions";
import { invitationSchema, loginSchema, memberFiltersSchema, newPasswordSchema } from "@/lib/validations";

describe("safePath", () => {
  it.each(["/profile", "/admin/homeowners?q=a&page=2"])("keeps %s", (path) => expect(safePath(path)).toBe(path));
  it.each([
    "https://evil.test", "//evil.test", "/\\evil.test", "/\t/evil.test", "/x/..//evil.test", "javascript:alert(1)", "evil", "", null, ["/a"],
  ])("rejects %s", (path) => expect(safePath(path)).toBeNull());
});

describe("tokens", () => {
  it("are random, well formed and stored as a hash the database accepts", () => {
    const token = createToken();
    expect(isToken(token)).toBe(true);
    expect(createToken()).not.toBe(token);
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(isToken("short")).toBe(false);
  });
});

describe("permissions", () => {
  it("send each role to its own dashboard and show homeowner management to admins only", () => {
    expect(homePath("homeowner")).toBe("/dashboard");
    expect(homePath("board_member")).toBe("/admin/dashboard");
    for (const role of ["homeowner", "board_member", "super_admin"] as const) expect(navigationFor(role).flatMap((item) => item.tab ?? [])).toEqual(["Home", "News", "Calendar", "Inbox"]);
    const canManage = (role: Parameters<typeof navigationFor>[0]) => navigationFor(role).some((item) => item.href === "/admin/homeowners");
    expect([canManage("homeowner"), canManage("board_member"), canManage("super_admin")]).toEqual([false, false, true]);
  });
});

describe("validation", () => {
  it("normalises email", () => expect(loginSchema.parse({ email: " A@Example.TEST ", password: "x" }).email).toBe("a@example.test"));
  it("enforces password rules", () => {
    const check = (password: string, confirm = password) => newPasswordSchema.safeParse({ password, confirm }).success;
    expect([check("a".repeat(11)), check("a".repeat(12)), check("a".repeat(73)), check("a".repeat(12), "b")]).toEqual([false, true, false, false]);
  });
  it("cannot invite a super admin", () => {
    const base = { full_name: "A", email: "a@example.test", property_id: "", new_unit: "" };
    expect(invitationSchema.safeParse({ ...base, role: "homeowner" }).success).toBe(true);
    expect(invitationSchema.safeParse({ ...base, role: "super_admin" }).success).toBe(false);
  });
  it("falls back on bad filters", () =>
    expect(memberFiltersSchema.parse({ q: ["a"], role: "x", page: "-1" })).toEqual({ q: "", role: "homeowner", status: "all", page: 1 }));
});
