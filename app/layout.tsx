import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Offline Free Fire Item Database & Developer API",
  description:
    "High-performance FFDB binary & JSON REST API for 35,321+ extracted Free Fire items, icons, rarities, and categories with HMAC-SHA256 edge gateway support.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased scroll-smooth`}
    >
      <body
        suppressHydrationWarning
        className="min-h-full bg-[#060912] text-slate-100 font-sans selection:bg-amber-400/30 selection:text-amber-200 overflow-x-hidden"
      >
        {children}
      </body>
    </html>
  );
}
