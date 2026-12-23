"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export function ErrorView({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div role="alert" className="flex max-w-md flex-col items-start gap-4 py-12">
      <h1 className="text-2xl font-semibold">This page could not be loaded</h1>
      <p className="text-muted-foreground">Nothing was changed. Try again, and tell a board member if it keeps happening.</p>
      <Button onClick={() => retry()}>Try again</Button>
    </div>
  );
}
