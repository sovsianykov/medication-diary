import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { PreferencesProvider } from "../lib/ui/PreferencesContext";

export const metadata: Metadata = {
  title: "Дневник приёма",
  description: "Локальный дневник приёма препаратов",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("medication-diary-theme");document.documentElement.dataset.theme=t==="dark-purple"?t:"light"}catch(e){document.documentElement.dataset.theme="light"}` }} /></head>
      <body><PreferencesProvider>{children}</PreferencesProvider></body>
    </html>
  );
}
