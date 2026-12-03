import type { Metadata } from "next";
import "./globals.css";
import { BrandProvider } from "@/components/BrandContext";

export const metadata: Metadata = {
  title: "Growvia AI — Freelance Management & Automation",
  description:
    "Personal AI-powered freelancing management and client acquisition system for Saumya Bansal.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F8FAFC] text-[#1E293B]">
        <BrandProvider>{children}</BrandProvider>
      </body>
    </html>
  );
}

