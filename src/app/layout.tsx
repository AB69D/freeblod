import type { Metadata, Viewport } from "next";
import { Hind_Siliguri } from "next/font/google";
import { Header, Footer, BottomNav, PwaRegister } from "@/components/Shell";
import { LangProvider } from "@/lib/i18n";
import "./globals.css";

// Self-hosted by Next.js at build time (no request to Google from visitors)
const font = Hind_Siliguri({ subsets: ["bengali", "latin"], weight: ["400", "500", "600", "700"], display: "swap" });

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "Free Blood Bank — রক্ত দিন, জীবন বাঁচান", template: "%s" },
  description: "এলাকা ও রক্তের গ্রুপ অনুযায়ী রক্তদাতা খুঁজুন অথবা ডোনার হিসেবে নিবন্ধন করুন। Find blood donors in Bangladesh by blood group and area — free.",
  applicationName: "Free Blood Bank",
  openGraph: { type: "website", siteName: "Free Blood Bank", title: "Free Blood Bank — রক্ত দিন, জীবন বাঁচান", description: "Find blood donors in Bangladesh by blood group and area.", locale: "bn_BD" },
  twitter: { card: "summary_large_image", title: "Free Blood Bank" },
  appleWebApp: { capable: true, title: "Free Blood Bank", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#1d4a86", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn">
      <body className={`${font.className} flex min-h-screen flex-col`}>
        <LangProvider>
          <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:text-brand">
            Skip to content
          </a>
          <Header />
          <main id="main" className="flex-1">{children}</main>
          <Footer />
          <BottomNav />
          <PwaRegister />
        </LangProvider>
      </body>
    </html>
  );
}
