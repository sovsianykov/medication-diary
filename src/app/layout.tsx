import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { PreferencesProvider } from "../lib/ui/PreferencesContext";
import { dictionaries } from "../lib/ui/copy";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const viewport: Viewport = { themeColor: "#5740a7" };

export const metadata: Metadata = {
  manifest: `${basePath}/manifest.webmanifest`,
  appleWebApp: { capable: true, title: "Med Diary", statusBarStyle: "default" },
  title: dictionaries.en.app,
  description: dictionaries.en.description,
  icons: {
    icon: [{ url: `${basePath}/favicon.ico`, sizes: "32x32" }, { url: `${basePath}/favicon.png`, sizes: "64x64", type: "image/png" }],
    apple: `${basePath}/apple-touch-icon.png`,
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="dark-purple" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("medication-diary-theme");document.documentElement.dataset.theme=t==="light"?t:"dark-purple"}catch(e){document.documentElement.dataset.theme="dark-purple"}` }} /></head>
      <body><PreferencesProvider>{children}</PreferencesProvider></body>
    </html>
  );
}
