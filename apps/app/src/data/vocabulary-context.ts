import { bibleRepository } from "./bible-repository";
import { matchesSavedContext } from "../domain/vocabulary";

export function vocabularyPassage(reference: string) {
  const match = /^(.*?)\s+(\d+):(\d+)$/.exec(reference);
  if (!match) return null;
  const book = bibleRepository
    .listBooks()
    .find((book) => book.en.toLowerCase() === match[1].toLowerCase());
  if (!book) return null;
  const chapter = Number(match[2]);
  const number = Number(match[3]);
  const verses = bibleRepository.getChapter(book.id, chapter);
  const verse = verses.find((item) => item.number === number);
  return verse ? { bookId: book.id, chapter, verse, verses } : null;
}

/** Never attach a current translation to a sentence saved from an older edition. */
export function vocabularyTranslation(
  reference: string,
  context: string,
  language = "en",
): string | null {
  const verse = vocabularyPassage(reference)?.verse;
  if (!verse || (language !== "en" && language !== "zh")) return null;
  return matchesSavedContext(context, verse[language])
    ? verse[language === "en" ? "zh" : "en"] || null
    : null;
}
