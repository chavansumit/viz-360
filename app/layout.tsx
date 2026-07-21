import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Viz 360 — Human directs. AI assists.",
  description: "AI-assisted visual storytelling and animatic production workspace.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
