import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import {
  Geist,
  Geist_Mono,
  Literata,
  Noto_Sans_Bengali,
  Noto_Sans_Devanagari,
  Noto_Sans_Gujarati,
  Noto_Sans_Gurmukhi,
  Noto_Sans_Kannada,
  Noto_Sans_Malayalam,
  Noto_Sans_Oriya,
  Noto_Sans_Tamil,
  Noto_Sans_Telugu,
} from "next/font/google";
import { Suspense } from "react";

import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const literata = Literata({
  variable: "--font-literata",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

const notoDevanagari = Noto_Sans_Devanagari({
  variable: "--font-noto-devanagari",
  subsets: ["devanagari"],
  weight: ["400", "500"],
});

// The other languages Smriti speaks. Not preloaded: most readers need one of them, or none.
const notoBengali = Noto_Sans_Bengali({ variable: "--font-noto-bengali", subsets: ["bengali"], preload: false });
const notoGujarati = Noto_Sans_Gujarati({ variable: "--font-noto-gujarati", subsets: ["gujarati"], preload: false });
const notoGurmukhi = Noto_Sans_Gurmukhi({ variable: "--font-noto-gurmukhi", subsets: ["gurmukhi"], preload: false });
const notoKannada = Noto_Sans_Kannada({ variable: "--font-noto-kannada", subsets: ["kannada"], preload: false });
const notoMalayalam = Noto_Sans_Malayalam({ variable: "--font-noto-malayalam", subsets: ["malayalam"], preload: false });
const notoOriya = Noto_Sans_Oriya({ variable: "--font-noto-oriya", subsets: ["oriya"], preload: false });
const notoTamil = Noto_Sans_Tamil({ variable: "--font-noto-tamil", subsets: ["tamil"], preload: false });
const notoTelugu = Noto_Sans_Telugu({ variable: "--font-noto-telugu", subsets: ["telugu"], preload: false });
const indic = [notoBengali, notoGujarati, notoGurmukhi, notoKannada, notoMalayalam, notoOriya, notoTamil, notoTelugu].map((font) => font.variable).join(" ");

export const metadata: Metadata = {
  // Each page names itself; the arrival page is just Smriti.
  title: { template: "%s · Smriti", default: "Smriti" },
  description: "Ask the book, in your language, and remember what you read.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${literata.variable} ${notoDevanagari.variable} ${indic} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ClerkProvider
          appearance={{
            cssLayerName: "clerk",
            // No "Development mode" ribbon on Clerk's own screens (Manage account).
            options: { unsafe_disableDevelopmentModeWarnings: true },
          }}
        >
          <Suspense>
            <SiteHeader />
          </Suspense>
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
