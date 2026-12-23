"use client";

import { useActionState } from "react";
import { resolveReport } from "@/app/admin/reports/actions";
import { FormMessage, SubmitButton } from "@/components/form";

export function ReportActions({ id }: { id: string }) {
  const [state, action] = useActionState(resolveReport, {});
  return (
    <div className="space-y-3">
      <FormMessage state={state} />
      <div className="flex flex-wrap gap-2">
        {(["remove", "dismiss"] as const).map((decision) => (
          <form key={decision} action={action}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="decision" value={decision} />
            <SubmitButton variant={decision === "remove" ? "destructive" : "outline"}>{decision === "remove" ? "Remove message" : "Dismiss report"}</SubmitButton>
          </form>
        ))}
      </div>
    </div>
  );
}
