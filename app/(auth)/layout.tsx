import Link from "next/link";
import { Brand } from "@/components/layout/brand";
import { LEGAL_PATHS } from "@/lib/legal";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[2fr_3fr]">
      <div className="flex flex-col justify-between bg-sidebar p-6 text-sidebar-foreground lg:p-12">
        <Brand className="text-white" />
        <p className="hidden max-w-xs font-heading text-2xl leading-snug text-white lg:block">
          A private space for Summit Shores homeowners and their board.
        </p>
        <p className="hidden text-sm lg:block">Access is by invitation only.</p>
      </div>
      <main className="flex items-start justify-center px-6 py-12 lg:items-center">
        <div className="w-full max-w-sm">
          <div className="space-y-6">{children}</div>
          <p className="mt-10 flex gap-5 text-sm text-muted-foreground">
            <Link href={LEGAL_PATHS.agreement} className="underline-offset-4 hover:underline">User agreement</Link>
            <Link href={LEGAL_PATHS.privacy} className="underline-offset-4 hover:underline">Privacy policy</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
