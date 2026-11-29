import type { VocabularyWord } from "./models";
export { scheduleReview } from "./word-memory";

export function normalizeWord(word: string): string {
  return word
    .trim()
    .normalize("NFC")
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}\p{M}]+$/gu, "");
}
export function vocabularyWordId(word: string, language = "en"): string {
  return language === "en" ? word : `${language}:${word}`;
}
export function createWord(
  word: string,
  meaning: string,
  reference: string,
  context: string,
  now = new Date(),
  language = "en",
): VocabularyWord {
  const normalized = normalizeWord(word);
  return {
    id: vocabularyWordId(normalized, language),
    word: normalized,
    ...(language === "en" ? {} : { language }),
    meaning: meaning.trim(),
    reference,
    context,
    createdAt: now.toISOString(),
    dueAt: now.toISOString(),
    repetitions: 0,
    interval: 0,
    ease: 2.5,
  };
}
export function dueWords(
  words: VocabularyWord[],
  now = new Date(),
): VocabularyWord[] {
  return words
    .filter((w) => new Date(w.dueAt).getTime() <= now.getTime())
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
}
export function forecast(
  words: VocabularyWord[],
  now = new Date(),
  days = 7,
): { date: Date; count: number }[] {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    const end = new Date(date);
    end.setDate(end.getDate() + 1);
    return {
      date,
      count: words.filter((w) => {
        const due = new Date(w.dueAt).getTime();
        return due < end.getTime() && (i === 0 || due >= date.getTime());
      }).length,
    };
  });
}
export function matchesSavedContext(saved: string, current: string): boolean {
  return !!saved.trim() && saved.trim() === current.trim();
}
export type VocabularyFilter = "all" | "due" | "new" | "learned";
export type VocabularySort = "recent" | "due" | "az";

export function selectVocabularyWords(
  words: readonly VocabularyWord[],
  filter: VocabularyFilter,
  query: string,
  sort: VocabularySort,
  now = new Date(),
): VocabularyWord[] {
  const needle = query.trim().toLowerCase();
  const result = words.filter((word) => {
    const matchesFilter =
      filter === "all" ||
      (filter === "due"
        ? new Date(word.dueAt).getTime() <= now.getTime()
        : filter === "new"
          ? !word.memory &&
            !word.firstReviewedAt &&
            word.repetitions === 0 &&
            word.interval === 0 &&
            word.ease >= 2.5
          : word.repetitions >= 3);
    if (!matchesFilter) return false;
    if (!needle) return true;
    return `${word.word} ${word.meaning} ${word.note ?? ""} ${word.reference}`
      .toLowerCase()
      .includes(needle);
  });
  // filter creates a new array, so sorting cannot mutate the saved words.
  return result.sort(
    sort === "az"
      ? (a, b) => a.word.localeCompare(b.word)
      : sort === "due"
        ? (a, b) =>
            a.dueAt.localeCompare(b.dueAt) ||
            b.createdAt.localeCompare(a.createdAt)
        : (a, b) => b.createdAt.localeCompare(a.createdAt),
  );
}
export function localDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
