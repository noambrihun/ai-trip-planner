import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Heebo } from "next/font/google";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { HeaderAuth } from "@/components/layout/HeaderAuth";
import { site } from "@/components/layout/site";
import "./globals.css";

const heebo = Heebo({
  subsets: ["hebrew", "latin"],
  display: "swap",
  variable: "--font-heebo",
});

export const metadata: Metadata = {
  title: {
    default: `${site.name} | מתכנן טיולים אישי`,
    template: `%s | ${site.name}`,
  },
  description: site.description,
  applicationName: site.name,
  openGraph: {
    locale: "he_IL",
    siteName: site.name,
    title: `${site.name} | מתכנן טיולים אישי`,
    description: site.description,
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b1f3a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="he" dir="rtl" className={`${heebo.variable} h-full antialiased`}>
      <body className={`${heebo.className} flex min-h-full flex-col bg-mist text-navy`}>
        <a href="#content" className="skip-link">
          דלגו לתוכן
        </a>
        <Header
          account={
            <Suspense fallback={<span className="inline-block h-11 w-44" aria-hidden="true" />}>
              <HeaderAuth />
            </Suspense>
          }
          mobileAccount={
            <Suspense fallback={null}>
              <HeaderAuth stacked />
            </Suspense>
          }
        />
        <main id="content" className="flex-1">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
