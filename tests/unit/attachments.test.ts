import { describe, expect, it } from "vitest";
import { contentMatches, fileProblem, mimeFor } from "@/lib/attachments/rules";

const bytes = (...values: (number | string)[]) => new Uint8Array(values.flatMap((v) => (typeof v === "string" ? [...v].map((c) => c.charCodeAt(0)) : [v])));

describe("attachment rules", () => {
  it.each(["photo.JPG", "a.b.pdf", "x.docx", "x.csv"])("allows %s", (name) => expect(fileProblem({ name, size: 10 })).toBeNull());
  it.each(["run.exe", "page.html", "image.svg", "macro.docm", "archive.zip", "photo.jpg.js", "pdf", "constructor", "x.constructor"])("refuses %s", (name) => {
    expect(mimeFor(name)).toBeUndefined();
    expect(fileProblem({ name, size: 10 })).toMatch(/not allowed/);
  });
  it("enforces size", () => {
    expect(fileProblem({ name: "a.pdf", size: 10 * 1024 * 1024 })).toBeNull();
    expect(fileProblem({ name: "a.pdf", size: 10 * 1024 * 1024 + 1 })).toMatch(/10 MB/);
    expect(fileProblem({ name: "a.pdf", size: 0 })).toMatch(/empty/);
  });
  it("recognises real contents and refuses disguised files", () => {
    expect(contentMatches("a.jpg", bytes(0xff, 0xd8, 0xff, 0xe0))).toBe(true);
    expect(contentMatches("a.webp", bytes("RIFF", 0, 0, 0, 0, "WEBP"))).toBe(true);
    expect(contentMatches("a.pdf", bytes("%PDF-1.7"))).toBe(true);
    expect(contentMatches("a.docx", bytes("PK", 3, 4))).toBe(true);
    expect(contentMatches("a.txt", bytes("hello"))).toBe(true);
    for (const name of ["a.jpg", "a.png", "a.pdf", "a.docx", "a.xls", "a.txt"]) expect(contentMatches(name, bytes("MZ", 0x90, 0)), name).toBe(false);
    expect(contentMatches("a.png", bytes("<svg onload=alert(1)>"))).toBe(false);
    expect(contentMatches("a.exe", bytes("MZ"))).toBe(false);
  });
});
