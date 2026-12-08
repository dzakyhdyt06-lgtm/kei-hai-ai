import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/sw-register";

export const metadata: Metadata = {
  title: "Kei Hai AI | Project Manager",
  description: "Project documentation and intelligent reporting workspace.",
  applicationName: "Kei Hai AI",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Kei Hai AI", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#ECEBE7",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>{children}<ServiceWorkerRegister/></body>
    </html>
  );
}
