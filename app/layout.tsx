import type { Metadata, Viewport } from "next";
import "./globals.css";
import ThemeProvider from "@/components/ThemeProvider";
import BlindAssist from "@/components/BlindAssist";
import PermissionGate from "@/components/PermissionGate";

export const metadata: Metadata = {
  title: "VisionNav AI – Navigate the World Without Sight",
  description: "AI-powered spatial audio guidance for visually impaired users.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body suppressHydrationWarning>
        <ThemeProvider>
          {children}
          <PermissionGate />
          <BlindAssist />
        </ThemeProvider>
      </body>
    </html>
  );
}
