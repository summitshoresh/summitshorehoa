import { ArrowRight, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { CategoryIcon, CategoryTag } from "@/components/announcements/badges";
import { ComingUp } from "@/components/announcements/coming-up";
import { LandscapePanel } from "@/components/layout/landscape";
import { PageHeader } from "@/components/layout/page-header";
import { Animated } from "@/components/motion";
import { Pager } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { ANNOUNCEMENT_LABELS } from "@/lib/labels";
import { isStaff } from "@/lib/permissions";
import { PER_PAGE, publishedAnnouncements } from "@/lib/queries/community";
import { cn } from "@/lib/utils";
import { announcementCategory } from "@/lib/validations";

export const metadata: Metadata = { title: "Announcements" };

export default async function AnnouncementsPage({ searchParams }: PageProps<"/announcements">) {
  const viewer = await requireUser();
  const params = await searchParams;
  const category = announcementCategory.optional().catch(undefined).parse(params.category);
  const page = z.coerce.number().int().min(1).max(10_000).catch(1).parse(params.page);
  const { rows, total } = await publishedAnnouncements(category, page);
  const href = (target: number, filter = category) => `/announcements?${new URLSearchParams({ ...(filter && { category: filter }), page: String(target) })}`;
  // The newest announcement leads the first page.
  const lead = page === 1 ? rows[0] : undefined;
  const others = lead ? rows.slice(1) : rows;
  const staff = isStaff(viewer.role);

  return (
    <>
      <PageHeader title="Announcements" description="News and notices from the association.">
        {staff && <Button asChild size="lg"><Link href="/admin/announcements/new"><Plus /> New announcement</Link></Button>}
      </PageHeader>
      <nav aria-label="Categories" className="mb-6 flex flex-wrap gap-x-6 border-b">
        {[undefined, ...announcementCategory.options].map((option) => (
          <Link key={option ?? "all"} href={option ? href(1, option) : "/announcements"} aria-current={option === category ? "true" : undefined}
            className={cn("-mb-px flex min-h-11 items-center gap-2 border-b-2 border-transparent text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
              option === category && "border-primary font-semibold text-foreground")}>
            {option && <CategoryIcon category={option} />}{option ? ANNOUNCEMENT_LABELS[option] : "All news"}
          </Link>
        ))}
      </nav>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <Animated name="news" value={`${category ?? "all"}|${page}`} className="min-w-0">
          {lead && (
            <LandscapePanel urgent={lead.category === "emergency"}>
              <Link href={`/announcements/${lead.id}`} className="group flex min-h-72 flex-col justify-end rounded-xl p-6 outline-none focus-visible:ring-3 focus-visible:ring-white/70 focus-visible:ring-inset sm:min-h-80 sm:p-9">
                <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/80"><CategoryTag category={lead.category} onDark /><time dateTime={lead.published_at!}>{formatDate(lead.published_at!)}</time></span>
                <span className="mt-3 block max-w-[22ch] font-heading text-3xl leading-tight font-semibold text-balance break-words sm:text-4xl">{lead.title}</span>
                <span className="mt-3 line-clamp-3 max-w-[60ch] leading-relaxed break-words text-white/85">{lead.content}</span>
                <span className="mt-6 inline-flex items-center gap-2 font-semibold underline-offset-4 group-hover:underline">Read announcement <ArrowRight className="size-4" aria-hidden /></span>
              </Link>
            </LandscapePanel>
          )}
          {others.length > 0 && (
            <section className={cn(lead && "mt-8")}>
              <h2 className="font-heading text-xl font-semibold">Earlier news</h2>
              <ul className="mt-2 divide-y">
                {others.map((item) => (
                  <li key={item.id}>
                    <Link href={`/announcements/${item.id}`} className="group grid gap-x-8 gap-y-2 rounded py-5 outline-none focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[9rem_minmax(0,1fr)]">
                      <span className="flex items-center gap-4 text-sm sm:flex-col sm:items-start sm:gap-1"><CategoryTag category={item.category} /><time dateTime={item.published_at!} className="text-muted-foreground">{formatDate(item.published_at!)}</time></span>
                      <span className="min-w-0">
                        <span className="block font-heading text-xl leading-snug font-semibold break-words underline-offset-4 group-hover:underline">{item.title}</span>
                        <span className="mt-1 line-clamp-2 max-w-[70ch] break-words text-muted-foreground">{item.content}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!rows.length && (
            <LandscapePanel>
              <div className="flex min-h-72 flex-col items-start justify-end p-6 sm:min-h-80 sm:p-9">
                <h2 className="max-w-[20ch] font-heading text-3xl leading-tight font-semibold text-balance sm:text-4xl">{category ? `No ${ANNOUNCEMENT_LABELS[category].toLowerCase()} announcements` : "No announcements yet"}</h2>
                <p className="mt-3 max-w-[50ch] text-white/85">{category ? "Other categories may have news for you." : staff ? "Write the first one to welcome members to the portal." : "News from the board will appear here, and your bell will let you know."}</p>
                {(category || staff) && <Button asChild size="lg" variant="secondary" className="mt-6"><Link href={category ? "/announcements" : "/admin/announcements/new"}>{category ? "See all news" : "Write an announcement"}</Link></Button>}
              </div>
            </LandscapePanel>
          )}
          <Pager page={page} total={total} size={PER_PAGE} href={(target) => href(target)} />
        </Animated>
        <ComingUp />
      </div>
    </>
  );
}
