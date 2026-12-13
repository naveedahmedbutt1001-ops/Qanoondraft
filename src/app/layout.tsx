import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "QanoonDraft — Pakistan's legal documents, drafted in minutes", template: "%s · QanoonDraft" },
  description: "Create professionally structured legal documents in English and Urdu with guided forms built for Pakistan.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
