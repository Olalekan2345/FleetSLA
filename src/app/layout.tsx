import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "FleetSLA", template: "%s · FleetSLA" },
  description: "Intelligent Logistics Agreements — measurable transport SLAs, real operational evidence, and GenLayer adjudication for judgment clauses.",
};

export const viewport = { themeColor: "#081A33" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
