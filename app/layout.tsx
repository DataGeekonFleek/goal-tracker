import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { AuthProvider } from "@/components/AuthProvider";

export const metadata: Metadata = {
  title: "Goal Tracker - Identity-Driven Goal Achievement",
  description: "Track your goals through identity statements, outcomes, processes, and daily tasks",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <Providers>{children}</Providers>
        </AuthProvider>
      </body>
    </html>
  );
}
