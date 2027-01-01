"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { dictionaries, type Dictionary } from "./copy";
import { DEFAULT_LANGUAGE, DEFAULT_THEME, LANGUAGE_KEY, THEME_KEY, parseLanguage, parseTheme, type Language, type Theme } from "./preferences";

type Preferences = { theme: Theme; language: Language; copy: Dictionary; setTheme: (theme: Theme) => void; setLanguage: (language: Language) => void };
const PreferencesContext = createContext<Preferences | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, updateTheme] = useState<Theme>(DEFAULT_THEME);
  const [language, updateLanguage] = useState<Language>(DEFAULT_LANGUAGE);
  useEffect(() => {
    let nextTheme: Theme = DEFAULT_THEME, nextLanguage: Language = DEFAULT_LANGUAGE;
    try { nextTheme = parseTheme(localStorage.getItem(THEME_KEY)); nextLanguage = parseLanguage(localStorage.getItem(LANGUAGE_KEY)); } catch { /* Storage is optional. */ }
    document.documentElement.dataset.theme = nextTheme;
    document.documentElement.lang = nextLanguage;
    queueMicrotask(() => { updateTheme(nextTheme); updateLanguage(nextLanguage); });
  }, []);
  useEffect(() => {
    document.title = dictionaries[language].app;
    document.querySelector('meta[name="description"]')?.setAttribute("content", dictionaries[language].description);
  }, [language]);
  function setTheme(value: Theme) {
    updateTheme(value); document.documentElement.dataset.theme = value;
    try { localStorage.setItem(THEME_KEY, value); } catch { /* Keep the in-memory preference. */ }
  }
  function setLanguage(value: Language) {
    updateLanguage(value); document.documentElement.lang = value;
    try { localStorage.setItem(LANGUAGE_KEY, value); } catch { /* Keep the in-memory preference. */ }
  }
  return <PreferencesContext.Provider value={{ theme, language, copy: dictionaries[language], setTheme, setLanguage }}>{children}</PreferencesContext.Provider>;
}
export function usePreferences(): Preferences {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error("PreferencesProvider is missing");
  return value;
}
