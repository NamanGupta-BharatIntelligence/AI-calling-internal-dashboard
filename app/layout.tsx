import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "sarvam-inbound | Labour Intelligence",
  description: "Calls, experiments and profiles",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable} h-full`}>
      <body className="min-h-full">
        <Suspense fallback={null}><Header /></Suspense>   {/* reads the pathname, which is unknown at build time on /campaigns/[id] */}
        <main className="lg:pl-56"><div className="max-w-6xl mx-auto px-4 lg:px-10 py-8">{children}</div></main>
      </body>
    </html>
  );
}
