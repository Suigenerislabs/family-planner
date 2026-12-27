import { ClerkProvider } from "@clerk/nextjs";
import "@fontsource-variable/gabarito";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Family planner", robots: { index: false }, manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/icon-180.png" }, appleWebApp: { capable: true, title: "Family", statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#12573a" };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><ClerkProvider signInUrl="/sign-in" afterSignOutUrl="/sign-in">{children}</ClerkProvider></body></html>;
}
