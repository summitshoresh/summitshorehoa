import Link from "next/link";
import { CATEGORY_DOT } from "@/components/calendar/colors";
import { format, formatTime } from "@/lib/calendar";
import { localNow } from "@/lib/format";
import { upcomingEvents } from "@/lib/queries/community";
import { cn } from "@/lib/utils";

export async function ComingUp() {
  const events = await upcomingEvents(localNow(), 4);
  return (
    <aside aria-labelledby="coming-up" className="rounded-xl border bg-card">
      <div className="flex items-baseline justify-between gap-3 px-5 pt-5 pb-3">
        <h2 id="coming-up" className="font-heading text-xl font-semibold">Coming up</h2>
        <Link href="/calendar" className="rounded text-sm font-medium text-primary underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">Open calendar</Link>
      </div>
      {events.length ? (
        <ul className="px-2 pb-2">
          {events.map((event) => (
            <li key={event.id}>
              <Link href={`/calendar?event=${event.id}`} className="flex gap-4 rounded-lg px-3 py-3 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
                <span className="w-10 shrink-0 text-center">
                  <span className="block text-xs font-semibold text-muted-foreground">{format(event.starts_at, { month: "short" })}</span>
                  <span className="block font-heading text-2xl leading-none font-semibold text-primary">{Number(event.starts_at.slice(8, 10))}</span>
                </span>
                <span className={cn("w-1 shrink-0 rounded-full", CATEGORY_DOT[event.category])} aria-hidden />
                <span className="min-w-0 text-sm">
                  <span className="block font-semibold break-words">{event.title}</span>
                  <span className="block break-words text-muted-foreground">{event.all_day ? "All day" : formatTime(event.starts_at)}{event.location && `, ${event.location}`}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="px-5 pb-5 text-sm text-muted-foreground">Nothing is scheduled yet.</p>}
    </aside>
  );
}
