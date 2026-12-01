import "server-only";
import { cookies } from "next/headers";
import { en, type Dict } from "./en";
import { so } from "./so";

export type Lang = "so" | "en";
export const DICTS: Record<Lang, Dict> = { so, en };

/** Somali is the default; the choice is stored in an HttpOnly cookie. */
export async function getLang(): Promise<Lang> {
  return (await cookies()).get("lang")?.value === "en" ? "en" : "so";
}

export async function getDict(): Promise<{ lang: Lang; t: Dict }> {
  const lang = await getLang();
  return { lang, t: DICTS[lang] };
}

/** Pick the field for the current language from a bilingual record (e.g. titleSo/titleEn). */
export function pick<T extends Record<string, unknown>>(row: T, base: string, lang: Lang): string {
  const v = row[`${base}${lang === "so" ? "So" : "En"}`];
  return typeof v === "string" ? v : "";
}
