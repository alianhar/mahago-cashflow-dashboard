import type { Metadata, Viewport } from "next";
import { RegisterSW } from "@/components/pwa";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kas mahago",
  description: "Dashboard kas dan setoran driver mahago",
  applicationName: "Kas mahago",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Kas mahago", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#ffd23f",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
