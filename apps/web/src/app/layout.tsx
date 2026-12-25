import "@/styles/globals.css";

import { type Metadata, type Viewport } from "next";
import { Geist } from "next/font/google";
import localFont from "next/font/local";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Suspense } from "react";

import { DEFAULT_LOOK, LOOK_SCRIPT } from "@/lib/look";
import { TRPCReactProvider } from "@/trpc/react";
import { ThemeProvider } from "@/providers/theme-provider";
import { LayoutProvider } from "@/providers/layout-provider";
import { ResponsiveToaster } from "@/components/ResponsiveToaster";
import Crisp from "@/components/Crisp";
import TopProgress from "@/components/loader/TopProgress";
import AppLifecycle from "@/components/native/AppLifecycle";
import BadgeSync from "@/components/native/BadgeSync";
import BiometricLock from "@/components/native/BiometricLock";
import HapticsToastBridge from "@/components/native/HapticsToastBridge";
import KeyboardHandler from "@/components/native/KeyboardHandler";
import OfflineBanner from "@/components/native/OfflineBanner";
import PushNotifications from "@/components/native/PushNotifications";
import StatusBarThemeSync from "@/components/native/StatusBarThemeSync";
import UpdateBanner from "@/components/native/UpdateBanner";
import WhatsNew from "@/components/native/WhatsNew";

export const metadata: Metadata = {
  title: "Tutly",
  description:
    "Empowering students with state-of-the-art tools and resources for academic success.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
});

// Not preloaded: nobody downloads these while today's look is on.
const onest = localFont({
  src: "../styles/fonts/onest-latin.woff2",
  weight: "400 700",
  variable: "--font-onest",
  preload: false,
});

const jetbrainsMono = localFont({
  src: "../styles/fonts/jetbrains-mono-latin.woff2",
  weight: "400 700",
  variable: "--font-jetbrains-mono",
  adjustFontFallback: false,
  preload: false,
});

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${geist.variable} ${onest.variable} ${jetbrainsMono.variable}`}
      data-look={DEFAULT_LOOK}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} />
      </head>
      <body>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <StatusBarThemeSync />
          <KeyboardHandler />
          <HapticsToastBridge />
          <OfflineBanner />
          <TRPCReactProvider>
            <AppLifecycle />
            <PushNotifications />
            <BadgeSync />
            <LayoutProvider>
              <NuqsAdapter>
                <Suspense fallback={null}>
                  <TopProgress />
                </Suspense>
                <ResponsiveToaster />
                <Crisp />
                <Suspense fallback={null}>{children}</Suspense>
                <BiometricLock />
                <UpdateBanner />
                <WhatsNew />
              </NuqsAdapter>
            </LayoutProvider>
          </TRPCReactProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
