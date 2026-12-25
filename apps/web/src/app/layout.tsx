import "@/styles/globals.css";

import { type Metadata, type Viewport } from "next";
import { Anek_Latin, JetBrains_Mono, Onest } from "next/font/google";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Suspense } from "react";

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

const onest = Onest({
  subsets: ["latin"],
  variable: "--font-onest",
});

/** Only the letter in a portrait uses this face. */
const anek = Anek_Latin({
  subsets: ["latin"],
  weight: "800",
  variable: "--font-anek",
  preload: false,
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  preload: false,
});

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${onest.variable} ${jetbrainsMono.variable} ${anek.variable}`}
      suppressHydrationWarning
    >
      <head />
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
