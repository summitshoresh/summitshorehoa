import type { Metadata } from "next";
import Link from "next/link";
import { selectClass } from "@/components/form";
import { MemberActions } from "@/components/homeowners/member-actions";
import { InvitationActions, InviteDialog } from "@/components/homeowners/member-forms";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { ROLE_LABELS } from "@/lib/labels";
import { listProperties, openInvitations, PAGE_SIZE, searchMembers } from "@/lib/queries/members";
import { memberFiltersSchema, type MemberFilters } from "@/lib/validations";

export const metadata: Metadata = { title: "Homeowners" };

const pageLink = (filters: MemberFilters, page: number) =>
  `/admin/homeowners?${new URLSearchParams({ ...filters, page: String(page) })}`;

export default async function HomeownersPage({ searchParams }: PageProps<"/admin/homeowners">) {
  const viewer = await requireAdmin();
  const filters = memberFiltersSchema.parse(await searchParams);
  const [{ rows, total }, invitations, properties] = await Promise.all([searchMembers(filters), openInvitations(), listProperties()]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <>
      <PageHeader title="Homeowners" description="Members of the portal and people you have invited.">
        <InviteDialog properties={properties} />
      </PageHeader>

      {invitations.length > 0 && (
        <section className="mb-8 rounded-lg border bg-card">
          <h2 className="border-b px-5 py-4 font-semibold">Open invitations</h2>
          <ul className="divide-y">
            {invitations.map((item) => (
              <li key={item.id} className="grid gap-3 px-5 py-4 md:grid-cols-2">
                <div className="min-w-0 text-sm">
                  <p className="font-medium">{item.full_name}</p>
                  <p className="break-words text-muted-foreground">{item.email}</p>
                  <p className="text-muted-foreground">
                    {ROLE_LABELS[item.role]}{item.property && `, unit ${item.property.unit_number}`}, {item.expired ? "expired" : "expires"} {formatDate(item.expires_at)}
                  </p>
                </div>
                <InvitationActions id={item.id} />
              </li>
            ))}
          </ul>
        </section>
      )}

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
                    <MemberActions member={{ id: row.id, full_name: row.full_name, email: row.email }} active={row.status === "active"} self={row.id === viewer.id} />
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
