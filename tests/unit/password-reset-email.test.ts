import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashToken } from "@/lib/auth/tokens";

const state = vi.hoisted(() => ({
  member: null as { id: string; email: string; full_name: string } | null,
  logs: [] as { dedupe_key: string; recipient_email: string; created_at: string }[],
  send: vi.fn(),
}));

vi.mock("@/lib/env", () => ({ env: () => ({ RESEND_API_KEY: "key", EMAIL_FROM: "HOA <noreply@portal.test>", SITE_URL: "https://portal.test" }) }));
vi.mock("resend", () => ({ Resend: class { emails = { send: state.send }; } }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    auth: { admin: { generateLink: async () => ({ data: { properties: { hashed_token: "tok" } }, error: null }) } },
    from: (table: string) => {
      const filters: ((row: Record<string, string>) => boolean)[] = [];
      let result: unknown = { count: 0, error: null };
      const query: Record<string, unknown> = {
        eq: (column: string, value: string) => { filters.push((row) => row[column] === value); return query; },
        gte: (column: string, value: string) => { filters.push((row) => row[column] >= value); return query; },
        insert: (row: { dedupe_key: string; recipient_email: string }) => {
          state.logs.push({ ...row, created_at: new Date().toISOString() });
          result = { data: { id: "log" }, error: null };
          return query;
        },
        maybeSingle: async () => ({
          data: table === "profiles" ? state.member : state.logs.find((row) => filters.every((matches) => matches(row))) ?? null,
          error: null,
        }),
        then: (resolve: (value: unknown) => void) => resolve(result),
      };
      for (const name of ["select", "single", "update"]) query[name] = () => query;
      return query;
    },
  }),
}));

const { findPasswordResetEmail, sendMemberPasswordReset, sendPasswordReset } = await import("@/lib/resend/password-reset");
const { passwordResetEmail } = await import("@/lib/resend/templates");

beforeEach(() => {
  state.member = { id: "m", email: "pat@example.test", full_name: "Pat" };
  state.logs = [];
  state.send.mockReset().mockResolvedValue({ data: { id: "provider" }, error: null });
});

describe("password reset", () => {
  it("emails a link to the portal's own page, which can then find the address", async () => {
    await sendPasswordReset("pat@example.test");
    const email = state.send.mock.calls[0][0];
    expect(email.to).toBe("pat@example.test");
    expect(email.html).toContain('href="https://portal.test/reset-password?token_hash=tok"');
    expect(await findPasswordResetEmail("tok")).toBe("pat@example.test");
  });

  it("sends nothing to an unknown address", async () => {
    state.member = null;
    await sendPasswordReset("nobody@example.test");
    expect(state.send).not.toHaveBeenCalled();
  });

  it("tells an admin whether the link was sent", async () => {
    expect(await sendMemberPasswordReset("m")).toBe("sent");
    expect(state.send.mock.calls[0][0].to).toBe("pat@example.test");
    state.send.mockResolvedValueOnce({ data: null, error: { name: "validation_error", message: "no" } });
    expect(await sendMemberPasswordReset("m")).toBe("failed");
    state.member = null;
    expect(await sendMemberPasswordReset("m")).toBeNull();
  });

  it("finds no address for an unknown or expired link", async () => {
    expect(await findPasswordResetEmail("other")).toBeNull();
    state.logs = [{ dedupe_key: `password_reset:${hashToken("tok")}`, recipient_email: "pat@example.test", created_at: new Date(Date.now() - 61 * 60 * 1000).toISOString() }];
    expect(await findPasswordResetEmail("tok")).toBeNull();
  });

  it("escapes names in the HTML", () => {
    const { html } = passwordResetEmail({ fullName: "<img src=x>", email: "a@b.test", link: "https://portal.test/reset-password?token_hash=t" });
    expect(html).not.toContain("<img src=x");
  });
});
