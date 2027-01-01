import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Book Factory Studio — The Fun Activity Coloring Guide Factory",
  description: "Local-first Book Studio, Review Workspace, and Print-Ready Publishing Engine",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#f6f7f9] text-[#101828]">{children}</body>
    </html>
  );
}

