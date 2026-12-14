import type { Metadata, Viewport } from "next";
import { studioFontVars } from "@/app/studio-fonts";
import { tokensCss } from "@/lib/design/css";
import { palette } from "@/lib/design/tokens";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Brand Studio", template: "%s · Brand Studio" },
  description: "On-brand social content for any brand, from its website.",
  robots: { index: false, follow: false, nocache: true },
};

export const viewport: Viewport = { themeColor: palette.ivory };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={studioFontVars}>
      <head>
        {/* Interface tokens (lib/design/tokens.ts) as CSS variables */}
        <style id="ui-tokens" dangerouslySetInnerHTML={{ __html: tokensCss() }} />
      </head>
      <body className="bg-studio min-h-screen antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:bg-ink focus:px-4 focus:py-2 focus:text-paper">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
