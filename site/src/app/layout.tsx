import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const SITE_URL = "https://opencalc-android.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "OpenCalc for Android - Native offline Casio-style scientific calculator",
  description:
    "OpenCalc 991-EX as a native offline Android app: haptic engine, CASI⚙ settings, history browser, share & copy, OLED/Light themes, quick model switch, per-model memory, JSON backup, home-screen widget, themed icon and SHA-256 verified updates. Free APK download; updated web calculator included.",
  openGraph: {
    title: "OpenCalc for Android — native offline scientific calculator",
    description:
      "Native haptics, history browser, themes, share, backup, home-screen widget and verified updates - 4 Casio models, 11 finishes, fully offline. Download the latest APK or try the updated web calculator.",
    type: "website",
    url: SITE_URL,
    siteName: "OpenCalc for Android",
    images: [
      {
        url: "/assets/icon.png",
        width: 512,
        height: 512,
        alt: "OpenCalc for Android app icon",
      },
    ],
  },
  icons: {
    icon: [{ url: "/assets/favicon.png", type: "image/png" }],
    apple: [{ url: "/assets/icon-180.png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#05070c",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
