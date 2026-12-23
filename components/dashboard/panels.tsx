import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { STATUS_LABELS } from "@/lib/labels";
import { formatDate } from "@/lib/format";
import type { ConversationStatus } from "@/types/database";

export function Stats({ items }: { items: { label: string; value: number }[] }) {
  return (
    <dl className="mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
      {items.map(({ label, value }) => (
        <div key={label} className="flex flex-col-reverse justify-end gap-1 bg-card p-5 last:odd:col-span-2 sm:last:odd:col-span-1">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="text-3xl font-semibold text-primary tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Panel({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <section className="rounded-lg border bg-card">
      <h2 className="border-b px-5 py-4 font-semibold">{title}</h2>
      {children.length ? <ul className="divide-y">{children}</ul> : <p className="px-5 py-8 text-sm text-muted-foreground">{empty}</p>}
    </section>
  );
}

export function PanelRow({ title, meta, date, href, children }: { title: string; meta?: string; date: string; href?: string; children?: React.ReactNode }) {
  return (
    <li className="flex items-start justify-between gap-4 px-5 py-3.5">
      <div className="min-w-0">
        <p className="line-clamp-2 text-sm font-medium break-words">{href ? <Link href={href} className="text-primary underline-offset-4 hover:underline">{title}</Link> : title}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{meta && `${meta}, `}<time dateTime={date}>{formatDate(date)}</time></p>
      </div>
      {children}
    </li>
  );
}

export function StatusBadge({ status }: { status: ConversationStatus }) {
  return <Badge variant={status === "pending" ? "default" : status === "in_progress" ? "secondary" : "outline"}>{STATUS_LABELS[status]}</Badge>;
}

type Conversation = { id: string; reference_number: string; subject: string; status: ConversationStatus; updated_at: string };

export function ConversationPanel({ title, empty, items }: { title: string; empty: string; items: Conversation[] }) {
  return (
    <Panel title={title} empty={empty}>
      {items.map((item) => (
        <PanelRow key={item.id} title={item.subject} meta={item.reference_number} date={item.updated_at}>
          <StatusBadge status={item.status} />
        </PanelRow>
      ))}
    </Panel>
  );
}
