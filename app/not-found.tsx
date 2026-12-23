import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md flex-col items-start justify-center gap-4 p-6">
      <h1 className="text-3xl font-semibold">Page not found</h1>
      <p className="text-muted-foreground">This page does not exist, or you do not have access to it.</p>
      <Button asChild><Link href="/">Go to your dashboard</Link></Button>
    </main>
  );
}
