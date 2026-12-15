import { PRODUCT_NAME } from "@/constants/product";
import type { Metadata } from "next";
import "antd/dist/reset.css";
import "./globals.css";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import { themeCss } from "@/constants/brand";
import { AppProviders } from "@/components/providers/app-providers";
import { DIWALI_BOOT_SCRIPT } from "@/lib/festive/diwali";

export const metadata: Metadata = {
  title: {
    default: `${PRODUCT_NAME} Operations Dashboard`,
    template: `%s — ${PRODUCT_NAME}`,
  },
  description: `Operations dashboard for ${PRODUCT_NAME} administrators.`,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <style>{themeCss}</style>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        {/* Diwali mode, before the first paint (lib/festive/diwali.ts). */}
        <script dangerouslySetInnerHTML={{ __html: DIWALI_BOOT_SCRIPT }} />
      </head>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
