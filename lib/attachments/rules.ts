export const MAX_FILES = 5;
export const MAX_BYTES = 10 * 1024 * 1024;

const TYPES: Record<string, { mime: string; signature: "jpeg" | "png" | "gif" | "webp" | "pdf" | "zip" | "ole" | "text" }> = {
  jpg: { mime: "image/jpeg", signature: "jpeg" },
  jpeg: { mime: "image/jpeg", signature: "jpeg" },
  png: { mime: "image/png", signature: "png" },
  gif: { mime: "image/gif", signature: "gif" },
  webp: { mime: "image/webp", signature: "webp" },
  pdf: { mime: "application/pdf", signature: "pdf" },
  doc: { mime: "application/msword", signature: "ole" },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", signature: "zip" },
  xls: { mime: "application/vnd.ms-excel", signature: "ole" },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", signature: "zip" },
  txt: { mime: "text/plain", signature: "text" },
  csv: { mime: "text/csv", signature: "text" },
};

export const ACCEPT = Object.keys(TYPES).map((extension) => `.${extension}`).join(",");
function typeOf(name: string) {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  return Object.hasOwn(TYPES, extension) ? TYPES[extension] : undefined;
}

/** The type comes from the extension; what the browser claims is ignored. */
export const mimeFor = (name: string) => (name.includes(".") ? typeOf(name)?.mime : undefined);
export const formatBytes = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
export const isImage = (mime: string) => mime.startsWith("image/");

export function fileProblem({ name, size }: { name: string; size: number }) {
  if (!mimeFor(name)) return `${name}: this file type is not allowed. Use images, PDF, Word, Excel or text files.`;
  if (size > MAX_BYTES) return `${name}: files can be up to 10 MB.`;
  if (size === 0) return `${name}: this file is empty.`;
  if (name.length > 200) return "One file has a name that is too long. Rename it and try again.";
  return null;
}

/** Checks that the first bytes really are the type the name claims, so a renamed program is refused. */
export function contentMatches(name: string, head: Uint8Array) {
  const starts = (...bytes: number[]) => bytes.every((byte, index) => head[index] === byte);
  const ascii = (offset: number, text: string) => [...text].every((char, index) => head[offset + index] === char.charCodeAt(0));
  switch (typeOf(name)?.signature) {
    case "jpeg": return starts(0xff, 0xd8, 0xff);
    case "png": return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case "gif": return ascii(0, "GIF87a") || ascii(0, "GIF89a");
    case "webp": return ascii(0, "RIFF") && ascii(8, "WEBP");
    case "pdf": return ascii(0, "%PDF-");
    case "zip": return starts(0x50, 0x4b, 0x03, 0x04);
    case "ole": return starts(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1);
    case "text": return head.length > 0 && !head.includes(0) && !ascii(0, "MZ");
    default: return false;
  }
}
