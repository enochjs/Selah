import {
  restoreThemePreference,
  type ThemePreference,
} from "./appearance";
import {
  addHymnReference,
  playlistName,
  restoreMusicLibrary,
  restoreRecentHymns,
  type HymnReference,
  type MusicPlaylist,
  type RecentHymn,
} from "./music-library";
import type {
  Locale,
  RepeatMode,
  ReviewRating,
  ReviewRecord,
  ScriptureRepeatMode,
  VocabularyWord,
  WordMemory,
} from "./models";
import type { ReadingPosition } from "./reading";
import { restoreReadingFontSize } from "./reading-appearance";
import { restoreReadingFonts, type ReadingFonts } from "./reading-fonts";
import { normalizeWord, vocabularyWordId } from "./vocabulary";
import type { SpellingRecord, SpellingStatus } from "./word-study";

export const BACKUP_FORMAT = "selah-backup";
export const BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 15 * 1024 * 1024;
export const BACKUP_REMINDER_RECORD_THRESHOLD = 20;
export const BACKUP_REMINDER_DAYS = 30;

export type BackupRestoreMode = "merge" | "replace";

export interface BackupPreferences {
  themePreference: ThemePreference;
  locale: Locale;
  primaryLocale: Locale;
  showTranslation: boolean;
  comparisonVersionId: string | null;
  fontSize: number;
  lineHeight: number;
  readingFonts: ReadingFonts;
  dailyGoal: number;
  showHomeVocabulary: boolean;
  repeatMode: RepeatMode;
  scriptureRepeatMode: ScriptureRepeatMode;
}

export interface BackupReadingData {
  readingPosition: ReadingPosition;
  recentReadings: ReadingPosition[];
  bookmarks: string[];
  readChapters: Record<string, string[]>;
}

export interface BackupVocabularyData {
  words: VocabularyWord[];
  reviews: ReviewRecord[];
  spellingAttempts: SpellingRecord[];
  pendingSpellingIds: string[];
}

export interface BackupMusicData {
  favoriteHymns: HymnReference[];
  musicPlaylists: MusicPlaylist[];
  recentHymns: RecentHymn[];
}

export interface BackupData {
  preferences: BackupPreferences;
  reading: BackupReadingData;
  vocabulary: BackupVocabularyData;
  music: BackupMusicData;
}

export interface SelahBackupFile {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  data: BackupData;
}

export interface BackupSource {
  themePreference: ThemePreference;
  locale: Locale;
  primaryLocale: Locale;
  showTranslation: boolean;
  comparisonVersionId: string | null;
  fontSize: number;
  lineHeight: number;
  readingFonts: ReadingFonts;
  dailyGoal: number;
  showHomeVocabulary: boolean;
  repeatMode: RepeatMode;
  scriptureRepeatMode: ScriptureRepeatMode;
  readingPosition: ReadingPosition;
  recentReadings: ReadingPosition[];
  bookmarks: string[];
  readChapters: Record<string, string[]>;
  words: VocabularyWord[];
  reviews: ReviewRecord[];
  spellingAttempts: SpellingRecord[];
  pendingSpellingIds: string[];
  favoriteHymns: HymnReference[];
  musicPlaylists: MusicPlaylist[];
  recentHymns: RecentHymn[];
}

export interface BackupRestoredState {
  themePreference: ThemePreference;
  locale: Locale;
  primaryLocale: Locale;
  showTranslation: boolean;
  comparisonVersionId: string | null;
  fontSize: number;
  lineHeight: number;
  readingFonts: ReadingFonts;
  dailyGoal: number;
  showHomeVocabulary: boolean;
  repeatMode: RepeatMode;
  scriptureRepeatMode: ScriptureRepeatMode;
  bookId: string;
  chapter: number;
  selectedVerse: number;
  readingPosition: ReadingPosition;
  recentReadings: ReadingPosition[];
  bookmarks: string[];
  readChapters: Record<string, string[]>;
  words: VocabularyWord[];
  reviews: ReviewRecord[];
  spellingAttempts: SpellingRecord[];
  pendingSpellingIds: string[];
  favoriteHymns: HymnReference[];
  musicPlaylists: MusicPlaylist[];
  recentHymns: RecentHymn[];
}

export interface BackupSummary {
  exportedAt: string;
  wordCount: number;
  reviewCount: number;
  bookmarkCount: number;
  favoriteHymnCount: number;
  playlistCount: number;
  playlistHymnCount: number;
  totalItems: number;
}

export type BackupParseError =
  | "invalid-json"
  | "unsupported-format"
  | "unsupported-version"
  | "invalid-data";

export type BackupParseResult =
  | { ok: true; backup: SelahBackupFile; summary: BackupSummary }
  | { ok: false; error: BackupParseError };

export interface BackupReminderState {
  totalRecords: number;
  overdue: boolean;
  daysSinceBackup: number | null;
}

export interface PickedBackupFile {
  name: string;
  text: string;
}

export type BackupFileErrorCode =
  | "sharing-unavailable"
  | "file-too-large"
  | "read-failed";

export class BackupFileError extends Error {
  readonly code: BackupFileErrorCode;
  constructor(code: BackupFileErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

const VALID_RATINGS = new Set<ReviewRating>(["again", "hard", "good", "easy"]);
const VALID_SPELLING_STATUS = new Set<SpellingStatus>([
  "wrong",
  "corrected",
  "independent",
]);
const VALID_LINE_HEIGHTS = new Set([1.4, 1.6, 1.8]);
const DEFAULT_READING_POSITION: ReadingPosition = {
  bookId: "psalms",
  chapter: 23,
  verse: 1,
  offset: 0,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function clampDailyGoal(value: unknown): number {
  const n = Math.round(finiteNumber(value, 10));
  return Math.max(1, Math.min(200, n));
}

function sanitizeLineHeight(value: unknown): number {
  return typeof value === "number" && VALID_LINE_HEIGHTS.has(value)
    ? value
    : 1.6;
}

function sanitizePosition(value: unknown): ReadingPosition | null {
  if (!isRecord(value)) return null;
  const bookId = typeof value.bookId === "string" ? value.bookId.trim() : "";
  const chapter = finiteNumber(value.chapter, NaN);
  const verse = finiteNumber(value.verse, NaN);
  if (!bookId || chapter < 1 || verse < 1) return null;
  const offset = Math.max(0, finiteNumber(value.offset, 0));
  return {
    bookId,
    chapter: Math.floor(chapter),
    verse: Math.floor(verse),
    offset,
  };
}

function sanitizeWordMemory(value: unknown): WordMemory | undefined {
  if (!isRecord(value)) return undefined;
  const state = value.state;
  if (state !== 0 && state !== 1 && state !== 2 && state !== 3)
    return undefined;
  if (typeof value.lastReview !== "string" || !value.lastReview.trim())
    return undefined;
  return {
    stability: Math.max(0, finiteNumber(value.stability, 0)),
    difficulty: Math.max(0, finiteNumber(value.difficulty, 0)),
    state,
    lastReview: value.lastReview,
    elapsedDays: Math.max(0, finiteNumber(value.elapsedDays, 0)),
    scheduledDays: Math.max(0, finiteNumber(value.scheduledDays, 0)),
    learningSteps: Math.max(0, Math.floor(finiteNumber(value.learningSteps, 0))),
    reviews: Math.max(0, Math.floor(finiteNumber(value.reviews, 0))),
    lapses: Math.max(0, Math.floor(finiteNumber(value.lapses, 0))),
  };
}

function sanitizeWord(value: unknown): VocabularyWord | null {
  if (!isRecord(value)) return null;
  const rawWord = typeof value.word === "string" ? normalizeWord(value.word) : "";
  if (!rawWord) return null;
  const language =
    typeof value.language === "string" && value.language.trim()
      ? value.language.trim()
      : undefined;
  const id =
    typeof value.id === "string" && value.id.trim()
      ? value.id.trim()
      : vocabularyWordId(rawWord, language);
  const nowIso = new Date().toISOString();
  const createdAt =
    typeof value.createdAt === "string" && value.createdAt.trim()
      ? value.createdAt
      : nowIso;
  const dueAt =
    typeof value.dueAt === "string" && value.dueAt.trim()
      ? value.dueAt
      : createdAt;
  const memory = sanitizeWordMemory(value.memory);
  const firstReviewedAt =
    typeof value.firstReviewedAt === "string" && value.firstReviewedAt.trim()
      ? value.firstReviewedAt
      : undefined;
  const note =
    typeof value.note === "string" && value.note.trim()
      ? value.note
      : undefined;
  return {
    id,
    word: rawWord,
    ...(language && language !== "en" ? { language } : {}),
    meaning: typeof value.meaning === "string" ? value.meaning : "",
    ...(note !== undefined ? { note } : {}),
    reference: typeof value.reference === "string" ? value.reference : "",
    context: typeof value.context === "string" ? value.context : "",
    createdAt,
    dueAt,
    repetitions: Math.max(0, Math.floor(finiteNumber(value.repetitions, 0))),
    interval: Math.max(0, finiteNumber(value.interval, 0)),
    ease: Math.max(1.3, finiteNumber(value.ease, 2.5)),
    ...(firstReviewedAt ? { firstReviewedAt } : {}),
    ...(memory ? { memory } : {}),
  };
}

function sanitizeReviews(value: unknown): ReviewRecord[] {
  if (!Array.isArray(value)) return [];
  const items: ReviewRecord[] = [];
  for (const row of value) {
    if (!isRecord(row)) continue;
    const wordId = typeof row.wordId === "string" ? row.wordId.trim() : "";
    const at = typeof row.at === "string" ? row.at.trim() : "";
    const rating = row.rating as ReviewRating;
    if (!wordId || !at || !VALID_RATINGS.has(rating)) continue;
    items.push({ wordId, rating, at });
  }
  return items.slice(-5000);
}

function sanitizeSpellingAttempts(value: unknown): SpellingRecord[] {
  if (!Array.isArray(value)) return [];
  const items: SpellingRecord[] = [];
  for (const row of value) {
    if (!isRecord(row)) continue;
    const wordId = typeof row.wordId === "string" ? row.wordId.trim() : "";
    const at = typeof row.at === "string" ? row.at.trim() : "";
    const status = row.status as SpellingStatus;
    if (!wordId || !at || !VALID_SPELLING_STATUS.has(status)) continue;
    items.push({ wordId, at, status });
  }
  return items.slice(-5000);
}

function sanitizeBookmarks(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const key = item.trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(key);
  }
  return result;
}

function sanitizeReadChapters(value: unknown): Record<string, string[]> {
  if (!isRecord(value)) return {};
  const result: Record<string, string[]> = {};
  for (const [bookId, chapters] of Object.entries(value)) {
    const key = bookId.trim();
    if (!key || !Array.isArray(chapters)) continue;
    const unique = [
      ...new Set(
        chapters
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    ];
    if (unique.length) result[key] = unique;
  }
  return result;
}

function dedupeRecentReadings(positions: ReadingPosition[]): ReadingPosition[] {
  const seen = new Set<string>();
  const result: ReadingPosition[] = [];
  for (const position of positions) {
    const key = `${position.bookId}:${position.chapter}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ ...position });
    if (result.length >= 6) break;
  }
  return result;
}

function cloneWord(word: VocabularyWord): VocabularyWord {
  return {
    ...word,
    ...(word.memory ? { memory: { ...word.memory } } : {}),
  };
}

export function backupFilename(exportedAt = new Date()): string {
  const year = exportedAt.getFullYear();
  const month = String(exportedAt.getMonth() + 1).padStart(2, "0");
  const day = String(exportedAt.getDate()).padStart(2, "0");
  return `selah-backup-${year}-${month}-${day}.json`;
}

export function createBackupFile(
  source: BackupSource,
  exportedAt = new Date(),
): SelahBackupFile {
  const readChapters: Record<string, string[]> = {};
  for (const [bookId, chapters] of Object.entries(source.readChapters)) {
    readChapters[bookId] = [...chapters];
  }
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: exportedAt.toISOString(),
    data: {
      preferences: {
        themePreference: source.themePreference,
        locale: source.locale,
        primaryLocale: source.primaryLocale,
        showTranslation: source.showTranslation,
        comparisonVersionId: source.comparisonVersionId,
        fontSize: source.fontSize,
        lineHeight: source.lineHeight,
        readingFonts: { ...source.readingFonts },
        dailyGoal: source.dailyGoal,
        showHomeVocabulary: source.showHomeVocabulary,
        repeatMode: source.repeatMode,
        scriptureRepeatMode: source.scriptureRepeatMode,
      },
      reading: {
        readingPosition: { ...source.readingPosition },
        recentReadings: source.recentReadings
          .slice(0, 6)
          .map((item) => ({ ...item })),
        bookmarks: [...source.bookmarks],
        readChapters,
      },
      vocabulary: {
        words: source.words.map(cloneWord),
        reviews: source.reviews.slice(-5000).map((item) => ({ ...item })),
        spellingAttempts: source.spellingAttempts
          .slice(-5000)
          .map((item) => ({ ...item })),
        pendingSpellingIds: [...source.pendingSpellingIds],
      },
      music: {
        favoriteHymns: source.favoriteHymns.map((item) => ({ ...item })),
        musicPlaylists: source.musicPlaylists.map((playlist) => ({
          ...playlist,
          hymns: playlist.hymns.map((hymn) => ({ ...hymn })),
        })),
        recentHymns: source.recentHymns
          .slice(0, 60)
          .map((item) => ({ ...item })),
      },
    },
  };
}

export function summarizeBackup(
  data: BackupData,
  exportedAt: string,
): BackupSummary {
  const playlistHymnCount = data.music.musicPlaylists.reduce(
    (sum, playlist) => sum + playlist.hymns.length,
    0,
  );
  const wordCount = data.vocabulary.words.length;
  const bookmarkCount = data.reading.bookmarks.length;
  const favoriteHymnCount = data.music.favoriteHymns.length;
  const playlistCount = data.music.musicPlaylists.length;
  return {
    exportedAt,
    wordCount,
    reviewCount: data.vocabulary.reviews.length,
    bookmarkCount,
    favoriteHymnCount,
    playlistCount,
    playlistHymnCount,
    totalItems: wordCount + bookmarkCount + favoriteHymnCount + playlistCount,
  };
}

export function parseBackupFile(raw: string): BackupParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "invalid-json" };
  }
  if (!isRecord(parsed) || parsed.format !== BACKUP_FORMAT) {
    return { ok: false, error: "unsupported-format" };
  }
  if (parsed.version !== BACKUP_VERSION) {
    return { ok: false, error: "unsupported-version" };
  }
  if (!isRecord(parsed.data)) {
    return { ok: false, error: "invalid-data" };
  }
  const exportedAt =
    typeof parsed.exportedAt === "string" &&
    Number.isFinite(Date.parse(parsed.exportedAt))
      ? parsed.exportedAt
      : new Date().toISOString();

  const rawData = parsed.data;
  const rawPrefs = isRecord(rawData.preferences) ? rawData.preferences : null;
  const rawReading = isRecord(rawData.reading) ? rawData.reading : null;
  const rawVocab = isRecord(rawData.vocabulary) ? rawData.vocabulary : null;
  const rawMusic = isRecord(rawData.music) ? rawData.music : null;
  if (!rawPrefs || !rawReading || !rawVocab || !rawMusic) {
    return { ok: false, error: "invalid-data" };
  }

  const wordsById = new Map<string, VocabularyWord>();
  if (Array.isArray(rawVocab.words)) {
    for (const item of rawVocab.words) {
      const word = sanitizeWord(item);
      if (word && !wordsById.has(word.id)) wordsById.set(word.id, word);
    }
  }
  const words = [...wordsById.values()];
  const pendingSpellingIds = Array.isArray(rawVocab.pendingSpellingIds)
    ? [
        ...new Set(
          rawVocab.pendingSpellingIds.filter(
            (id): id is string => typeof id === "string" && wordsById.has(id),
          ),
        ),
      ]
    : [];

  const readingPosition =
    sanitizePosition(rawReading.readingPosition) ?? DEFAULT_READING_POSITION;
  const recentRaw = Array.isArray(rawReading.recentReadings)
    ? rawReading.recentReadings
        .map(sanitizePosition)
        .filter((item): item is ReadingPosition => item !== null)
    : [];
  const recentReadings = dedupeRecentReadings(
    recentRaw.length ? recentRaw : [readingPosition],
  );

  const restoredMusic = restoreMusicLibrary(
    rawMusic.favoriteHymns,
    rawMusic.musicPlaylists,
  );
  const recentHymns = restoreRecentHymns(rawMusic.recentHymns);

  const preferences: BackupPreferences = {
    themePreference: restoreThemePreference(rawPrefs.themePreference),
    locale: rawPrefs.locale === "en" ? "en" : "zh",
    primaryLocale: rawPrefs.primaryLocale === "en" ? "en" : "zh",
    showTranslation:
      typeof rawPrefs.showTranslation === "boolean"
        ? rawPrefs.showTranslation
        : true,
    comparisonVersionId:
      typeof rawPrefs.comparisonVersionId === "string"
        ? rawPrefs.comparisonVersionId
        : null,
    fontSize: restoreReadingFontSize(rawPrefs.fontSize),
    lineHeight: sanitizeLineHeight(rawPrefs.lineHeight),
    readingFonts: restoreReadingFonts(rawPrefs.readingFonts),
    dailyGoal: clampDailyGoal(rawPrefs.dailyGoal),
    showHomeVocabulary:
      typeof rawPrefs.showHomeVocabulary === "boolean"
        ? rawPrefs.showHomeVocabulary
        : true,
    repeatMode:
      rawPrefs.repeatMode === "verse" ||
      rawPrefs.repeatMode === "chapter" ||
      rawPrefs.repeatMode === "shuffle"
        ? rawPrefs.repeatMode
        : "off",
    scriptureRepeatMode:
      rawPrefs.scriptureRepeatMode === "verse" ||
      rawPrefs.scriptureRepeatMode === "chapter"
        ? rawPrefs.scriptureRepeatMode
        : "off",
  };

  const data: BackupData = {
    preferences,
    reading: {
      readingPosition,
      recentReadings,
      bookmarks: sanitizeBookmarks(rawReading.bookmarks),
      readChapters: sanitizeReadChapters(rawReading.readChapters),
    },
    vocabulary: {
      words,
      reviews: sanitizeReviews(rawVocab.reviews),
      spellingAttempts: sanitizeSpellingAttempts(rawVocab.spellingAttempts),
      pendingSpellingIds,
    },
    music: {
      favoriteHymns: restoredMusic.favoriteHymns,
      musicPlaylists: restoredMusic.musicPlaylists,
      recentHymns,
    },
  };

  return {
    ok: true,
    backup: {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt,
      data,
    },
    summary: summarizeBackup(data, exportedAt),
  };
}

function wordProgressRank(word: VocabularyWord): number {
  return word.memory?.reviews ?? word.repetitions;
}

function wordReviewTimestamp(word: VocabularyWord): number {
  const stamp = word.memory?.lastReview ?? word.firstReviewedAt ?? word.createdAt;
  const parsed = Date.parse(stamp);
  return Number.isFinite(parsed) ? parsed : 0;
}

function earlierIso(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (!Number.isFinite(ta)) return b;
  if (!Number.isFinite(tb)) return a;
  return ta <= tb ? a : b;
}

function mergeTwoWords(
  current: VocabularyWord,
  incoming: VocabularyWord,
): VocabularyWord {
  const currentRank = wordProgressRank(current);
  const incomingRank = wordProgressRank(incoming);
  const preferIncoming =
    incomingRank > currentRank ||
    (incomingRank === currentRank &&
      wordReviewTimestamp(incoming) > wordReviewTimestamp(current));
  const primary = preferIncoming ? incoming : current;
  const secondary = preferIncoming ? current : incoming;
  const meaning = primary.meaning.trim() ? primary.meaning : secondary.meaning;
  const note = primary.note?.trim()
    ? primary.note
    : secondary.note?.trim()
      ? secondary.note
      : undefined;
  const reference = primary.reference.trim()
    ? primary.reference
    : secondary.reference;
  const context = primary.context.trim() ? primary.context : secondary.context;
  const createdAt =
    earlierIso(current.createdAt, incoming.createdAt) ?? primary.createdAt;
  const firstReviewedAt = earlierIso(
    current.firstReviewedAt,
    incoming.firstReviewedAt,
  );
  return {
    ...cloneWord(primary),
    meaning,
    ...(note !== undefined ? { note } : {}),
    reference,
    context,
    createdAt,
    ...(firstReviewedAt ? { firstReviewedAt } : {}),
  };
}

function isFreshDefaultReading(current: BackupSource): boolean {
  return (
    current.readingPosition.bookId === DEFAULT_READING_POSITION.bookId &&
    current.readingPosition.chapter === DEFAULT_READING_POSITION.chapter &&
    current.readingPosition.verse === DEFAULT_READING_POSITION.verse &&
    current.readingPosition.offset === 0 &&
    current.bookmarks.length === 0 &&
    current.words.length === 0 &&
    current.recentReadings.length <= 1
  );
}

function mergePlaylists(
  current: MusicPlaylist[],
  incoming: MusicPlaylist[],
): MusicPlaylist[] {
  const result = current.map((playlist) => ({
    ...playlist,
    hymns: playlist.hymns.map((hymn) => ({ ...hymn })),
  }));
  const byId = new Map(result.map((playlist) => [playlist.id, playlist]));
  const byName = new Map(
    result.map((playlist) => [
      (playlistName(playlist.name) ?? playlist.name.trim()).toLowerCase(),
      playlist,
    ]),
  );

  for (const item of incoming) {
    const normalizedName = (
      playlistName(item.name) ?? item.name.trim()
    ).toLowerCase();
    const target = byId.get(item.id) ?? byName.get(normalizedName);
    if (target) {
      let nextHymns = target.hymns;
      for (const hymn of item.hymns) {
        nextHymns = addHymnReference(nextHymns, hymn);
      }
      target.hymns = nextHymns;
    } else {
      const cloned: MusicPlaylist = {
        id: item.id,
        name: item.name,
        hymns: item.hymns.map((hymn) => ({ ...hymn })),
      };
      result.push(cloned);
      byId.set(cloned.id, cloned);
      if (normalizedName) byName.set(normalizedName, cloned);
    }
  }
  return result;
}

export function mergeBackupState(
  current: BackupSource,
  backup: BackupData,
): BackupRestoredState {
  const mergedWords = new Map<string, VocabularyWord>();
  for (const word of current.words) {
    mergedWords.set(word.id, cloneWord(word));
  }
  for (const word of backup.vocabulary.words) {
    const existing = mergedWords.get(word.id);
    mergedWords.set(
      word.id,
      existing ? mergeTwoWords(existing, word) : cloneWord(word),
    );
  }
  const words = [...mergedWords.values()];

  const reviewMap = new Map<string, ReviewRecord>();
  for (const record of [...current.reviews, ...backup.vocabulary.reviews]) {
    const key = `${record.wordId}|${record.at}|${record.rating}`;
    if (!reviewMap.has(key)) reviewMap.set(key, { ...record });
  }
  const reviews = [...reviewMap.values()]
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(-5000);

  const spellingMap = new Map<string, SpellingRecord>();
  for (const record of [
    ...current.spellingAttempts,
    ...backup.vocabulary.spellingAttempts,
  ]) {
    const key = `${record.wordId}|${record.at}|${record.status}`;
    if (!spellingMap.has(key)) spellingMap.set(key, { ...record });
  }
  const spellingAttempts = [...spellingMap.values()]
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(-5000);

  const pendingSpellingIds = [
    ...new Set([
      ...current.pendingSpellingIds,
      ...backup.vocabulary.pendingSpellingIds,
    ]),
  ].filter((id) => mergedWords.has(id));

  const bookmarks = [
    ...new Set([...current.bookmarks, ...backup.reading.bookmarks]),
  ];

  const readChapters: Record<string, string[]> = {};
  for (const [bookId, chapters] of Object.entries(current.readChapters)) {
    readChapters[bookId] = [...chapters];
  }
  for (const [bookId, chapters] of Object.entries(
    backup.reading.readChapters,
  )) {
    readChapters[bookId] = [
      ...new Set([...(readChapters[bookId] ?? []), ...chapters]),
    ];
  }

  const useBackupPosition = isFreshDefaultReading(current);
  const readingPosition = useBackupPosition
    ? { ...backup.reading.readingPosition }
    : { ...current.readingPosition };
  const recentReadings = dedupeRecentReadings(
    useBackupPosition
      ? [
          backup.reading.readingPosition,
          ...backup.reading.recentReadings,
          ...current.recentReadings,
        ]
      : [
          ...current.recentReadings,
          backup.reading.readingPosition,
          ...backup.reading.recentReadings,
        ],
  );

  let favoriteHymns = current.favoriteHymns.map((item) => ({ ...item }));
  for (const hymn of backup.music.favoriteHymns) {
    favoriteHymns = addHymnReference(favoriteHymns, hymn);
  }

  const musicPlaylists = mergePlaylists(
    current.musicPlaylists,
    backup.music.musicPlaylists,
  );

  const recentHymnMap = new Map<string, RecentHymn>();
  for (const item of [...current.recentHymns, ...backup.music.recentHymns]) {
    const existing = recentHymnMap.get(item.id);
    if (!existing || item.playedAt > existing.playedAt) {
      recentHymnMap.set(item.id, { ...item });
    }
  }
  const recentHymns = [...recentHymnMap.values()]
    .sort((a, b) => b.playedAt - a.playedAt)
    .slice(0, 60);

  return {
    themePreference: current.themePreference,
    locale: current.locale,
    primaryLocale: current.primaryLocale,
    showTranslation: current.showTranslation,
    comparisonVersionId: current.comparisonVersionId,
    fontSize: current.fontSize,
    lineHeight: current.lineHeight,
    readingFonts: { ...current.readingFonts },
    dailyGoal: current.dailyGoal,
    showHomeVocabulary: current.showHomeVocabulary,
    repeatMode: current.repeatMode,
    scriptureRepeatMode: current.scriptureRepeatMode,
    bookId: readingPosition.bookId,
    chapter: readingPosition.chapter,
    selectedVerse: readingPosition.verse,
    readingPosition,
    recentReadings,
    bookmarks,
    readChapters,
    words,
    reviews,
    spellingAttempts,
    pendingSpellingIds,
    favoriteHymns,
    musicPlaylists,
    recentHymns,
  };
}

export function replaceBackupState(backup: BackupData): BackupRestoredState {
  const readingPosition = { ...backup.reading.readingPosition };
  const readChapters: Record<string, string[]> = {};
  for (const [bookId, chapters] of Object.entries(
    backup.reading.readChapters,
  )) {
    readChapters[bookId] = [...chapters];
  }
  return {
    ...backup.preferences,
    readingFonts: { ...backup.preferences.readingFonts },
    bookId: readingPosition.bookId,
    chapter: readingPosition.chapter,
    selectedVerse: readingPosition.verse,
    readingPosition,
    recentReadings: dedupeRecentReadings(
      backup.reading.recentReadings.length
        ? backup.reading.recentReadings
        : [readingPosition],
    ),
    bookmarks: [...backup.reading.bookmarks],
    readChapters,
    words: backup.vocabulary.words.map(cloneWord),
    reviews: backup.vocabulary.reviews.slice(-5000).map((item) => ({ ...item })),
    spellingAttempts: backup.vocabulary.spellingAttempts
      .slice(-5000)
      .map((item) => ({ ...item })),
    pendingSpellingIds: [...backup.vocabulary.pendingSpellingIds],
    favoriteHymns: backup.music.favoriteHymns.map((item) => ({ ...item })),
    musicPlaylists: backup.music.musicPlaylists.map((playlist) => ({
      ...playlist,
      hymns: playlist.hymns.map((hymn) => ({ ...hymn })),
    })),
    recentHymns: backup.music.recentHymns
      .slice(0, 60)
      .map((item) => ({ ...item })),
  };
}

export function backupReminderState(
  source: {
    wordCount: number;
    bookmarkCount: number;
    favoriteHymnCount: number;
    playlistCount: number;
    lastBackupAt: string | null;
  },
  now = new Date(),
): BackupReminderState {
  const totalRecords =
    source.wordCount +
    source.bookmarkCount +
    source.favoriteHymnCount +
    source.playlistCount;
  const parsedLast = source.lastBackupAt ? Date.parse(source.lastBackupAt) : NaN;
  const daysSinceBackup = Number.isFinite(parsedLast)
    ? Math.max(0, Math.floor((now.getTime() - parsedLast) / 86_400_000))
    : null;
  const overdue =
    totalRecords >= BACKUP_REMINDER_RECORD_THRESHOLD &&
    (daysSinceBackup === null || daysSinceBackup >= BACKUP_REMINDER_DAYS);
  return {
    totalRecords,
    overdue,
    daysSinceBackup,
  };
}
