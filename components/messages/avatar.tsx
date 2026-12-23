import { cn } from "@/lib/utils";

const TONES = ["bg-[#1b365d] text-white", "bg-[#3d6b8e] text-white", "bg-[#2f6f6b] text-white", "bg-[#7a5a3a] text-white", "bg-[#6a5480] text-white"];

export function Avatar({ name, photo, className }: { name: string; photo?: string; className?: string }) {
  const words = name.trim().split(/\s+/);
  const initials = [words[0], words.length > 1 ? words[words.length - 1] : ""].map((word) => [...word][0] ?? "").join("").toUpperCase();
  const tone = TONES[[...name].reduce((sum, char) => sum + char.codePointAt(0)!, 0) % TONES.length];
  return (
    <span aria-hidden className={cn("relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-semibold", tone, className)}>
      {initials}
      {/* Covers the initials, which stay visible if the photo cannot be loaded. */}
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element -- private photo, already small, that must not be cached by the optimizer
        <img src={photo} alt="" className="absolute inset-0 size-full object-cover" />
      )}
    </span>
  );
}
