import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kas mahago",
  description: "Dashboard kas dan setoran driver mahago",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0f8c3c", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
