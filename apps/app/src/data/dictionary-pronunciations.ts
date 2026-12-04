import pronunciationRows from "@selah/content/dictionary-pronunciations.json";
import type { DictionaryPronunciation } from "../domain/dictionary";

const pronunciations: Record<string, string[]> = pronunciationRows;

const own = <T>(record: Record<string, T>, word: string): T | undefined =>
  Object.hasOwn(record, word) ? record[word] : undefined;

export function lookupOfflinePronunciations(
  word: string,
  lemma?: string,
): { us?: string; uk?: string } {
  const bare = word.replace(/'s$/, "");
  const direct = own(pronunciations, bare);
  const row = direct ?? (lemma && lemma !== bare ? own(pronunciations, lemma) : undefined);
  if (!row) return {};
  const us = row[0]?.trim() || undefined;
  const uk = row[1]?.trim() || undefined;
  return { us, uk };
}

export function buildAccentPronunciations({
  us,
  uk,
  fallback,
}: {
  us?: string;
  uk?: string;
  fallback?: string;
}): DictionaryPronunciation[] {
  const items: DictionaryPronunciation[] = [];
  if (us) items.push({ accent: "us", phonetic: us });
  if (uk) items.push({ accent: "uk", phonetic: uk });
  if (!items.length && fallback) {
    items.push({ accent: "other", phonetic: fallback });
  }
  return items;
}

export function normalizeEcdictPhonetic(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const normalized = trimmed
    .replace(/ә/g, "ə")
    .replace(/:/g, "ː")
    .replace(/'/g, "ˈ")
    .replace(/(^|[\s,;])\.([a-zɑ-ʒ])/gi, "$1ˌ$2");
  return normalized.startsWith("/") && normalized.endsWith("/")
    ? normalized
    : `/${normalized}/`;
}
