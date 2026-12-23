import type { EventCategory } from "@/types/database";

export const CATEGORY_DOT: Record<EventCategory, string> = {
  meeting: "bg-[#1b365d]", social: "bg-[#2f7d6d]", maintenance: "bg-[#b0691c]", deadline: "bg-[#b3322e]", other: "bg-[#6a5480]",
};
export const CATEGORY_CHIP: Record<EventCategory, string> = {
  meeting: "border-[#1b365d] bg-[#e4ebf4] text-[#1b365d]", social: "border-[#2f7d6d] bg-[#e0f0ec] text-[#1c5548]",
  maintenance: "border-[#b0691c] bg-[#f8ecdc] text-[#74430f]", deadline: "border-[#b3322e] bg-[#f9e5e4] text-[#8a2420]",
  other: "border-[#6a5480] bg-[#eee9f3] text-[#4d3b60]",
};
