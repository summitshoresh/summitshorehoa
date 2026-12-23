import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/lib/auth/session";

export default async function Layout({ children }: { children: React.ReactNode }) {
  return <AppShell viewer={await requireUser()}>{children}</AppShell>;
}
