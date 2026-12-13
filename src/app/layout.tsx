import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

// Self-hosted at build time (no request to Google from visitors' browsers).
const brand = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font-brand", display: "swap" });

export const metadata: Metadata = {
  title: { default: "QanoonDraft — Pakistan's legal documents, drafted in minutes", template: "%s · QanoonDraft" },
  description: "Create professionally structured legal documents in English and Urdu with guided forms built for Pakistan.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={brand.variable}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
