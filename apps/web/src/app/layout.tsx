import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono, Patrick_Hand } from "next/font/google";
import AppFrame from "@/components/AppFrame";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/** Recipe notes, on devices without Bradley Hand. */
const handwriting = Patrick_Hand({
  variable: "--font-handwriting",
  subsets: ["latin"],
  weight: "400",
  preload: false,
});

export const metadata: Metadata = {
  title: "Pantry",
  description: "Manage your recipes and pantry.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${handwriting.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-white text-zinc-950 dark:bg-black dark:text-zinc-50">
        <AppFrame>{children}</AppFrame>
      </body>
    </html>
  );
}
