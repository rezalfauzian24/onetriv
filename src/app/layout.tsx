import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ONE TRIV — Satu Tujuan, Satu Perjalanan",
  description:
    "ONE TRIV: Satu Tujuan, Satu Perjalanan — Marketplace Open Trip Berbasis Web dengan Integrasi AI Agent.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="font-sans text-ink-900 min-h-screen selection:bg-teal-600 selection:text-white relative">
        {children}
      </body>
    </html>
  );
}
