import Link from "next/link";
import { Brand } from "@/components/layout/brand";
import { PageMotion } from "@/components/motion";
import { LEGAL_PATHS } from "@/lib/legal";

const link = "rounded underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white/70";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 bg-sidebar px-6 py-5 text-sm text-white">
        <Link href="/" className={link}><Brand /></Link>
        <nav aria-label="Policies" className="flex gap-6">
          <Link href={LEGAL_PATHS.agreement} className={link}>User agreement</Link>
          <Link href={LEGAL_PATHS.privacy} className={link}>Privacy policy</Link>
        </nav>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-12"><PageMotion>{children}</PageMotion></main>
    </>
  );
}
