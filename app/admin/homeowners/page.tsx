import type { Metadata } from "next";
import Link from "next/link";
import { selectClass } from "@/components/form";
import { MemberActions } from "@/components/homeowners/member-actions";
import { InvitationActions, InviteDialog } from "@/components/homeowners/member-forms";
import { PageHeader } from "@/components/layout/page-header";
import { Animated } from "@/components/motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { ROLE_LABELS } from "@/lib/labels";
import { listProperties, openInvitations, PAGE_SIZE, searchMembers } from "@/lib/queries/members";
import { cn } from "@/lib/utils";
import { memberFiltersSchema, type MemberFilters } from "@/lib/validations";

export const metadata: Metadata = { title: "Homeowners" };

const pageLink = (filters: MemberFilters, page: number) =>
  `/admin/homeowners?${new URLSearchParams({ ...filters, page: String(page) })}`;

export default async function HomeownersPage({ searchParams }: PageProps<"/admin/homeowners">) {
  const viewer = await requireAdmin();
  const params = await searchParams;
  const invited = params.tab === "invited";
  const [invitations, properties] = await Promise.all([openInvitations(), listProperties()]);
  const tabs = [
    { label: "Members", href: "/admin/homeowners", current: !invited },
    { label: "Invited", href: "/admin/homeowners?tab=invited", current: invited, count: invitations.length },
  ];
  return (
    <>
      <PageHeader title="Homeowners" description="Members of the portal and people you have invited.">
        <InviteDialog properties={properties} />
      </PageHeader>

      <nav aria-label="Member lists" className="mb-6 flex gap-x-6 border-b">
        {tabs.map(({ label, href, current, count }) => (
          <Link key={label} href={href} aria-current={current ? "page" : undefined}
            className={cn("-mb-px flex min-h-11 items-center gap-2 border-b-2 border-transparent text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
              current && "border-primary font-semibold text-foreground")}>
            {label}{!!count && <Badge variant="secondary" className="tabular-nums">{count}</Badge>}
          </Link>
        ))}
      </nav>
      <Animated name="member-lists" value={invited ? "invited" : "members"}>
        {invited ? <Invitations items={invitations} /> : <Members filters={memberFiltersSchema.parse(params)} viewerId={viewer.id} />}
      </Animated>
    </>
  );
}

function Invitations({ items }: { items: Awaited<ReturnType<typeof openInvitations>> }) {
  if (!items.length) {
    return (
      <div className="rounded-lg border bg-card px-5 py-12 text-sm">
        <p className="font-medium">No open invitations</p>
        <p className="mt-1 text-muted-foreground">People you invite are listed here until they create their password.</p>
      </div>
    );
  }
  return (
    <ul aria-label="Open invitations" className="divide-y rounded-lg border bg-card">
      {items.map((item) => (
        <li key={item.id} className="grid gap-3 px-5 py-4 md:grid-cols-2">
          <div className="min-w-0 text-sm">
            <p className="flex flex-wrap items-center gap-2 font-medium">{item.full_name}<Badge variant={item.expired ? "outline" : "secondary"}>{item.expired ? "Expired" : "Waiting"}</Badge></p>
            <p className="break-words text-muted-foreground">{item.email}</p>
            <p className="text-muted-foreground">
              {ROLE_LABELS[item.role]}{item.property && `, unit ${item.property.unit_number}`}, {item.expired ? "expired" : "expires"} {formatDate(item.expires_at)}
            </p>
          </div>
          <InvitationActions id={item.id} />
        </li>
      ))}
    </ul>
  );
}

async function Members({ filters, viewerId }: { filters: MemberFilters; viewerId: string }) {
  const { rows, total } = await searchMembers(filters);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <>
      <form className="mb-4 grid items-end gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
        <div className="space-y-2">
          <Label htmlFor="q">Search</Label>
          <Input id="q" name="q" type="search" defaultValue={filters.q} placeholder="Name, email or unit" className="h-10 bg-card" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="role">Role</Label>
          <select id="role" name="role" defaultValue={filters.role} className={selectClass}>
            <option value="all">All roles</option>
            {Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="status">Status</Label>
          <select id="status" name="status" defaultValue={filters.status} className={selectClass}>
            <option value="all">Any status</option>
            <option value="active">Active</option>
            <option value="deactivated">Deactivated</option>
          </select>
        </div>
        <Button type="submit" variant="outline" size="lg">Apply</Button>
      </form>

      <div className="rounded-lg border bg-card">
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                {["Name", "Email", "Unit", "Role", "Status", "Registered"].map((label) => <TableHead key={label} className="px-4">{label}</TableHead>)}
                <TableHead className="px-4 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="px-4 py-3">
                    <Link href={`/admin/homeowners/${row.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{row.full_name}</Link>
                  </TableCell>
                  <TableCell className="px-4">{row.email}</TableCell>
                  <TableCell className="px-4">{row.unit_number ?? "Not assigned"}</TableCell>
                  <TableCell className="px-4">{ROLE_LABELS[row.role]}</TableCell>
                  <TableCell className="px-4"><Badge variant={row.status === "active" ? "secondary" : "outline"}>{row.status === "active" ? "Active" : "Deactivated"}</Badge></TableCell>
                  <TableCell className="px-4">{formatDate(row.created_at)}</TableCell>
                  <TableCell className="px-4 py-1.5">
                    <MemberActions member={{ id: row.id, full_name: row.full_name, email: row.email }} active={row.status === "active"} self={row.id === viewerId} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <div className="px-5 py-12 text-sm">
            <p className="font-medium">No members found</p>
            <p className="mt-1 text-muted-foreground">Change the search or filters, or invite someone new.</p>
          </div>
        )}
      </div>

      {(pages > 1 || filters.page > 1) && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-sm">
          <span className="text-muted-foreground">{total ? `Page ${filters.page} of ${pages}, ${total} members` : "No results on this page"}</span>
          <span className="flex gap-2">
            {filters.page > 1 && <Button asChild variant="outline"><Link href={pageLink(filters, total ? filters.page - 1 : 1)}>{total ? "Previous" : "First page"}</Link></Button>}
            {filters.page < pages && <Button asChild variant="outline"><Link href={pageLink(filters, filters.page + 1)}>Next</Link></Button>}
          </span>
        </nav>
      )}
    </>
  );
}
