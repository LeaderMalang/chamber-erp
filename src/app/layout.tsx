import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Noto_Nastaliq_Urdu } from "next/font/google";
import { StoreProvider } from "@/lib/store";
import { GuideTracker } from "@/components/guide-wizard";
import { PRODUCT, VENDOR } from "@/lib/data/config";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const nastaliq = Noto_Nastaliq_Urdu({ variable: "--font-nastaliq", subsets: ["arabic"], weight: ["400", "600"] });

export const metadata: Metadata = {
  title: `${PRODUCT} — Chamber demo`,
  description: `${VENDOR}: an AI-first, WhatsApp-first ERP for Chambers of Commerce & Industry. Demo with mock data.`,
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0b6e5f" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${nastaliq.variable} h-full antialiased`}>
      <body className="min-h-full">
        <StoreProvider>
          {children}
          <GuideTracker />
        </StoreProvider>
      </body>
    </html>
  );
}
