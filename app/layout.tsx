import type { Metadata, Viewport } from "next";
import { Public_Sans, Source_Serif_4 } from "next/font/google";
import { AppSetup } from "@/components/layout/install-app";
import { BRAND_NAVY } from "@/lib/brand";
import "./globals.css";

const publicSans = Public_Sans({ variable: "--font-public-sans", subsets: ["latin"] });
const sourceSerif = Source_Serif_4({ variable: "--font-source-serif", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Summit Shores HOA", template: "%s | Summit Shores HOA" },
  description: "Private portal for Summit Shores homeowners and board members.",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Summit Shores", statusBarStyle: "black" },
};

// "cover" lets the bottom bar reach the edge of phones without a home button.
export const viewport: Viewport = { themeColor: BRAND_NAVY, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${publicSans.variable} ${sourceSerif.variable} h-full antialiased`}>
      <body className="min-h-full">{children}<AppSetup /></body>
    </html>
  );
}
