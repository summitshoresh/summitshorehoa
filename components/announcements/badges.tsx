import { CalendarClock, Landmark, type LucideIcon, Megaphone, TriangleAlert, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ANNOUNCEMENT_LABELS, ANNOUNCEMENT_STATUS_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { AnnouncementCategory, AnnouncementStatus } from "@/types/database";

/** The colors match the same kinds of event on the calendar. */
const CATEGORY_STYLE: Record<AnnouncementCategory, { icon: LucideIcon; color: string }> = {
  general: { icon: Megaphone, color: "text-[#1c5548]" },
  emergency: { icon: TriangleAlert, color: "text-[#b3322e]" },
  maintenance: { icon: Wrench, color: "text-[#8a500f]" },
  board_communication: { icon: Landmark, color: "text-[#5b4670]" },
  meeting_notice: { icon: CalendarClock, color: "text-[#1b365d]" },
};

export function CategoryIcon({ category, className }: { category: AnnouncementCategory; className?: string }) {
  const { icon: Icon, color } = CATEGORY_STYLE[category];
  return <Icon className={cn("size-4 shrink-0", color, className)} aria-hidden />;
}
export function CategoryTag({ category, onDark }: { category: AnnouncementCategory; onDark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm font-semibold", onDark ? "text-white" : CATEGORY_STYLE[category].color)}>
      <CategoryIcon category={category} className={onDark ? "text-white" : undefined} />{ANNOUNCEMENT_LABELS[category]}
    </span>
  );
}
export const AnnouncementStatusBadge = ({ status }: { status: AnnouncementStatus }) =>
  <Badge variant={status === "pending_approval" ? "default" : status === "published" ? "secondary" : "outline"}>{ANNOUNCEMENT_STATUS_LABELS[status]}</Badge>;
