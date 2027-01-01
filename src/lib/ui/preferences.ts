export type Theme = "light" | "dark-purple";
export type Language = "ru" | "en" | "uk";
export const THEME_KEY = "medication-diary-theme";
export const LANGUAGE_KEY = "medication-diary-language";
export const DEFAULT_THEME: Theme = "dark-purple";
export const DEFAULT_LANGUAGE: Language = "en";
export function parseTheme(value: string | null): Theme {
  return value === "light" || value === "dark-purple" ? value : DEFAULT_THEME;
}
export function parseLanguage(value: string | null): Language {
  return value === "ru" || value === "en" || value === "uk" ? value : DEFAULT_LANGUAGE;
}

export type DataMode = "personal" | "demo";
export const DATA_MODE_KEY = "medication-diary-mode";
export function parseDataMode(value: string | null): DataMode {
  return value === "demo" ? "demo" : "personal";
}
