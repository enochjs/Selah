export interface DailyVerseReference {
  bookId: string;
  chapter: number;
  verse: number;
  endVerse?: number;
}
export const dailyVerseArtworkThemes: readonly [
  "新生",
  "牧养",
  "平安",
  "盼望",
  "光",
  "话语",
  "丰收",
  "安息",
  "同在",
  "恩典",
];
export type DailyVerseArtworkTheme = (typeof dailyVerseArtworkThemes)[number];
export interface DailyVerseImage {
  id: string;
  file: string;
  sha256: string;
  author: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
  width: number;
  height: number;
  theme: string;
}
export interface DailyVerseEntry {
  id: string;
  date: string;
  reference: DailyVerseReference;
  imageId: string;
  theme: string;
  status: "draft" | "approved" | "withdrawn";
  reviewedAt?: string;
  reviewedBy?: string;
}
export interface DailyVerseCatalog {
  revision: number;
  images: DailyVerseImage[];
  items: DailyVerseEntry[];
}
export function isDateKey(value: unknown): boolean;
export function localDateKey(date?: Date): string;
export function addDays(date: string, days: number): string;
export function parseDailyVerseCatalog(value: unknown): DailyVerseCatalog;
export function selectDailyVerse(
  catalog: DailyVerseCatalog,
  date: string,
): { entry: DailyVerseEntry | null; stale: boolean };
export function publishedDailyVerseCatalog(
  catalog: DailyVerseCatalog,
): DailyVerseCatalog;
