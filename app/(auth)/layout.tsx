import { Check, LogIn } from "lucide-react";
import { Lato } from "next/font/google";
import Link from "next/link";
import { PageMotion } from "@/components/motion";
import { LEGAL_PATHS } from "@/lib/legal";
import { cn } from "@/lib/utils";

const lato = Lato({ variable: "--font-lato", subsets: ["latin"], weight: ["400", "700", "900"] });

const HIGHLIGHTS = ["Secure sign-in", "Announcements & events", "Private messages"];
const link = "rounded font-bold underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={cn(lato.variable, "auth-theme relative isolate flex min-h-dvh flex-col bg-card font-sans text-foreground side:items-center side:justify-center side:py-10")}>
      {/* Colors the page up to the card's own divide: half the page, less a tenth of the card, whose panel takes 40%. */}
      <div aria-hidden className="absolute inset-y-0 left-0 -z-10 hidden w-[calc(50%-min(100%-4rem,64rem)*0.1)] bg-sidebar side:block" />
      <div className="flex flex-1 flex-col side:grid side:min-h-[min(40rem,calc(100dvh-10rem))] side:w-[min(100%-4rem,64rem)] side:flex-none side:grid-cols-[2fr_3fr] side:overflow-hidden side:rounded-xl side:shadow-[0_16px_50px_rgb(0_0_0/0.35)]">
        <div className="flex flex-col items-center justify-center bg-sidebar px-6 py-9 text-center text-white side:px-8">
          <LogIn className="size-14 side:size-20" strokeWidth={2.25} aria-hidden />
          <p className="mt-2 text-3xl font-black side:text-[2.125rem] side:leading-tight">Homeowner Portal</p>
          <p className="mt-3 max-w-64 text-lg leading-relaxed text-balance text-sidebar-foreground">Your Summit Shores account, news and messages, all in one place.</p>
          <ul className="mt-7 hidden space-y-2.5 text-left text-sidebar-foreground lg:block [@media(max-height:31rem)]:hidden">
            {HIGHLIGHTS.map((text) => (
              <li key={text} className="flex items-center gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-white/20 text-white"><Check className="size-3.5" strokeWidth={3} aria-hidden /></span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <main className="flex flex-1 flex-col justify-start bg-card px-6 py-10 side:justify-center side:px-10 lg:px-24">
          <PageMotion className="mx-auto w-full max-w-md space-y-6 [&_[type=submit]]:h-14 [&_[type=submit]]:text-lg [&_[type=submit]]:font-bold [&_[type=submit]]:shadow-[0_6px_16px_rgb(16_35_63/0.25)] [&_input:not([type=checkbox])]:h-12 [&_input:not([type=checkbox])]:text-base [&_label]:text-base [&_label]:font-bold">
            {children}
          </PageMotion>
        </main>
      </div>
      {/* Sits under the white part of the card, clear of the navy. */}
      <footer className="flex flex-wrap justify-center gap-x-5 gap-y-2 px-6 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-center text-sm side:w-[min(100%-4rem,64rem)] side:pt-9 side:pr-0 side:pb-0 side:pl-[calc(min(100%-4rem,64rem)*0.4)]">
        <span>© {new Date().getFullYear()} Summit Shores HOA. Access is by invitation only.</span>
        <span className="flex gap-5">
          <Link href={LEGAL_PATHS.agreement} className={link}>User agreement</Link>
          <Link href={LEGAL_PATHS.privacy} className={link}>Privacy policy</Link>
        </span>
      </footer>
    </div>
  );
}
