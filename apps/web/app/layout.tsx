import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata } from "next";
import { Suspense } from "react";
import type { ReactNode } from "react";

import { THEME_SCRIPT } from "@/components/shell/theme-toggle";

import { Providers } from "./providers";
import "./globals.css";

// Fonts ship with the app (the `geist` package) so a self-hosted install never calls Google Fonts.

export const metadata: Metadata = {
  title: "SanjayaWatch",
  description: "Self-hosted monitoring for your databases, logs and metrics.",
};

export default function RootLayout({ children }: { children: ReactNode }): ReactNode {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <Providers>
          <Suspense>{children}</Suspense>
        </Providers>
      </body>
    </html>
  );
}
