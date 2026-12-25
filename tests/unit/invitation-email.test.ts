import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>,
  invitation: null as { email: string; full_name: string } | null,
  recent: 0,
  duplicate: false,
  updates: [] as Record<string, unknown>[],
  send: vi.fn(),
}));

vi.mock("@/lib/env", () => ({ env: () => state.env }));
vi.mock("resend", () => ({ Resend: class { emails = { send: state.send }; } }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      let result: unknown = table === "user_invitations" ? { data: state.invitation, error: null } : { count: state.recent, error: null };
      const query: Record<string, unknown> = {
        insert: () => {
          result = state.duplicate ? { data: null, error: { code: "23505" } } : { data: { id: "log" }, error: null };
          return query;
        },
        update: (values: Record<string, unknown>) => {
          state.updates.push(values);
          return query;
        },
        then: (resolve: (value: unknown) => void) => resolve(result),
      };
      for (const name of ["select", "eq", "is", "gte", "maybeSingle", "single"]) query[name] = () => query;
      return query;
    },
  }),
}));

const { sendInvitationEmail } = await import("@/lib/resend/invitations");
const { invitationEmail } = await import("@/lib/resend/templates");
const input = { invitationId: "i", tokenHash: "h", link: "https://portal.test/accept-invitation?token=t" };

beforeEach(() => {
  state.env = { RESEND_API_KEY: "key", EMAIL_FROM: "HOA <noreply@portal.test>" };
  state.invitation = { email: "stored@example.test", full_name: "Pat" };
  state.recent = 0;
  state.duplicate = false;
  state.updates = [];
  state.send.mockReset().mockResolvedValue({ data: { id: "provider" }, error: null });
});

describe("invitation email", () => {
  it("goes only to the stored address and is logged", async () => {
    expect(await sendInvitationEmail(input)).toBe("sent");
    expect(state.send).toHaveBeenCalledOnce();
    expect(state.send.mock.calls[0][0]).toMatchObject({ from: "HOA <noreply@portal.test>", to: "stored@example.test" });
    expect(state.updates).toEqual([{ status: "sent", provider_message_id: "provider", error: null }]);
  });

  it("records a rejected or crashed send as failed", async () => {
    state.send.mockResolvedValueOnce({ data: null, error: { name: "validation_error", message: "domain not verified" } });
    expect(await sendInvitationEmail(input)).toBe("failed");
    state.send.mockRejectedValueOnce(new Error("network"));
    expect(await sendInvitationEmail(input)).toBe("failed");
    expect(state.updates.map((row) => row.status)).toEqual(["failed", "failed"]);
  });

  it("sends nothing without a key, for a closed invitation, for a repeat, or past the daily limit", async () => {
    state.env.RESEND_API_KEY = undefined;
    expect(await sendInvitationEmail(input)).toBe("disabled");
    state.env.RESEND_API_KEY = "key";
    state.duplicate = true;
    expect(await sendInvitationEmail(input)).toBe("failed");
    state.recent = 5;
    expect(await sendInvitationEmail(input)).toBe("limited");
    state.invitation = null;
    expect(await sendInvitationEmail(input)).toBe("failed");
    expect(state.send).not.toHaveBeenCalled();
  });

  it("has its own wording for the president", async () => {
    await sendInvitationEmail({ ...input, president: true });
    const { subject, html, text } = state.send.mock.calls[0][0];
    expect(subject).toMatch(/President/);
    for (const body of [html, text]) expect(body).toMatch(/President of Summit Shores[^]*accept-invitation\?token=t/);
    expect(invitationEmail({ fullName: "Pat", email: "a@b.test", link: input.link }).html).not.toMatch(/President/);
  });

  it("escapes names in the HTML", () => {
    const { html } = invitationEmail({ fullName: `<img src=x onerror="a">`, email: "a@b.test", link: input.link });
    expect(html).not.toContain("<img src=x");
    expect(html).toContain(input.link);
  });
});
