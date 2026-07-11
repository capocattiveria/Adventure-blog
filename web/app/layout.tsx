import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { getSiteConfig } from "@/lib/siteConfig";
import "./globals.css";
// Token colors for code blocks inside post content (see rehype-highlight in
// PostBody/PostEditorForm) — our own .markdown-body rules still control the
// block's background/padding, this only colors the syntax tokens.
import "highlight.js/styles/github.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Dynamic (not a static `metadata` export) so the <title> reflects
// app/config/site.yaml's name without a rebuild.
export function generateMetadata(): Metadata {
  const { name } = getSiteConfig();
  return {
    title: name,
    description: "Travel and adventure stories",
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
