import { describe, expect, it } from "vitest";
import { forwardBody, forwardSubject, mailHref } from "@/lib/mail";

describe("mail helpers", () => {
  it("builds links that keep the current list", () => {
    expect(mailHref({ folder: "inbox", page: 1, q: "", unread: false })).toBe("/messages");
    expect(mailHref({ folder: "sent", q: "a&b", unread: true, page: 2 }, "id")).toBe("/messages/id?folder=sent&q=a%26b&unread=1&page=2");
  });
  it("forwards within the message limits, without stacking prefixes", () => {
    expect(forwardSubject("Fwd: Fence")).toBe("Fwd: Fence");
    expect(forwardSubject("x".repeat(200))).toHaveLength(200);
    const body = forwardBody({ from: "Pat", date: "today", subject: "Fence", body: "y".repeat(10_000) });
    expect(body).toHaveLength(10_000);
    expect(body).toContain("From: Pat");
  });
});
