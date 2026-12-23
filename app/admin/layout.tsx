import { AppShell } from "@/components/layout/app-shell";
import { requireStaff } from "@/lib/auth/session";

export default async function Layout({ children }: { children: React.ReactNode }) {
  return <AppShell viewer={await requireStaff()}>{children}</AppShell>;
}
