import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Attachments } from "@/components/messages/attachments";
import { ReportActions } from "@/components/messages/report-actions";
import { requireAdmin } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import { openReports } from "@/lib/queries/messages";

export const metadata: Metadata = { title: "Reported messages" };

export default async function ReportsPage() {
  await requireAdmin();
  const reports = await openReports();
  return (
    <div className="max-w-3xl">
      <PageHeader title="Reported messages" description="You can see only messages a member has reported, not the rest of their conversation." />
      {reports.length ? (
        <ul className="space-y-6">
          {reports.map((report) => (
            <li key={report.id} className="space-y-4 rounded-lg border bg-card p-5">
              <div>
                <p className="text-sm text-muted-foreground">Reported by {report.reporter_name}, {formatDateTime(report.created_at)}</p>
                <p className="mt-1 break-words whitespace-pre-wrap">{report.reason}</p>
              </div>
              <div className="rounded-md border bg-muted p-4">
                <p className="text-sm">
                  <Link href={`/admin/homeowners/${report.sender_id}`} className="font-semibold text-primary underline underline-offset-4">{report.sender_name}</Link>{" "}
                  <span className="text-muted-foreground">wrote on {formatDateTime(report.sent_at)}</span>
                </p>
                <p className="mt-1 break-words whitespace-pre-wrap">{report.message_body || "No text, files only."}</p>
                <Attachments files={report.attachments} />
              </div>
              <ReportActions id={report.id} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-lg border bg-card px-5 py-12 text-sm">
          <p className="font-medium">No open reports</p>
          <p className="mt-1 text-muted-foreground">Messages that members report will appear here for review.</p>
        </div>
      )}
    </div>
  );
}
