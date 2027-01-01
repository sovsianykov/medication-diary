export type Theme = "light" | "dark-purple";
export type Language = "ru" | "en" | "uk";
export const THEME_KEY = "medication-diary-theme";
export const LANGUAGE_KEY = "medication-diary-language";
export function parseTheme(value: string | null): Theme {
  return value === "dark-purple" ? value : "light";
}
export function parseLanguage(value: string | null): Language {
  return value === "en" || value === "uk" ? value : "ru";
}
