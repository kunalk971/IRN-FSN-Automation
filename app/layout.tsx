import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IRN FSN Reconciliation",
  description: "Automate FSN and IRN verification without manual pivot tables."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
