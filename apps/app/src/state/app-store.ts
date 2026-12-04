import {
  restoreThemePreference,
  type ThemePreference,
} from "../domain/appearance";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { appStorageRecovery, createAppStorage } from "./app-storage";
import {
  defaultReadingFontSize,
  restoreReadingFontSize,
} from "../domain/reading-appearance";
import {
  defaultReadingFonts,
  restoreReadingFonts,
  type ReadingFonts,
} from "../domain/reading-fonts";
import type {
  Locale,
  ReadingMode,
  VocabularyWord,
  ReviewRating,
  ReviewRecord,
  CustomSong,
  RepeatMode,
  ScriptureRepeatMode,
} from "../domain/models";
import {
  createWord,
  normalizeWord,
  vocabularyWordId,
  scheduleReview,
} from "../domain/vocabulary";
import {
  advanceSpelling,
  advanceStudy,
  canSpell,
  createStudySession,
  getStudyPlan,
  gradeStudy,
  removeFromStudy,
  revealStudy,
  startSpelling,
  STUDY_BATCH_SIZE,
  submitSpelling,
  undoStudy,
  type RecallMode,
  type SpellingRecord,
  type StudyMode,
  type StudySession,
} from "../domain/word-study";
import {
  rememberReadingPosition,
  type ReadingPosition,
} from "../domain/reading";
import {
  mergeBackupState,
  replaceBackupState,
  type BackupData,
  type BackupRestoreMode,
  type BackupSource,
} from "../domain/backup";
import {
  addHymnReference,
  moveHymnReference,
  playlistName,
  restoreLastHymnPlayback,
  restoreMusicLibrary,
  restoreRecentHymns,
  sanitizeLastHymnPlayback,
  type LastHymnPlayback,
  type RecentHymn,
  restorePlaylistSelection,
  type MusicPlaylistSelection,
  type HymnReference,
  type MusicPlaylist,
} from "../domain/music-library";

interface AppState {
  hydrated: boolean;
  themePreference: ThemePreference;
  setThemePreference: (preference: ThemePreference) => void;
  locale: Locale;
  primaryLocale: Locale;
  showTranslation: boolean;
  comparisonVersionId: string | null;
  fontSize: number;
  lineHeight: number;
  readingFonts: ReadingFonts;
  bookId: string;
  chapter: number;
  selectedVerse: number;
  readerChromeHidden: boolean;
  readingPosition: ReadingPosition;
  readingRequest: ReadingPosition | null;
  followingNarration: boolean;
  recentReadings: ReadingPosition[];
  dailyGoal: number;
  showHomeVocabulary: boolean;
  setShowHomeVocabulary: (show: boolean) => void;
  lastBackupAt: string | null;
  recordBackupExport: (at?: string) => void;
  restoreBackup: (data: BackupData, mode: BackupRestoreMode) => void;
  words: VocabularyWord[];
  reviews: ReviewRecord[];
  activeStudyMode: StudyMode | null;
  setActiveStudyMode: (mode: StudyMode | null) => void;
  studySessions: Record<StudyMode, StudySession | null>;
  spellingAttempts: SpellingRecord[];
  pendingSpellingIds: string[];
  bookmarks: string[];
  readChapters: Record<string, string[]>;
  songs: CustomSong[];
  favoriteHymns: HymnReference[];
  recentHymns: RecentHymn[];
  lastHymnPlayback: LastHymnPlayback | null;
  rememberHymn: (hymn: HymnReference, playedAt?: number) => void;
  saveLastHymnPlayback: (playback: LastHymnPlayback) => void;
  musicPlaylists: MusicPlaylist[];
  currentMusicPlaylist: MusicPlaylistSelection | null;
  setCurrentMusicPlaylist: (selection: MusicPlaylistSelection | null) => void;
  repeatMode: RepeatMode;
  scriptureRepeatMode: ScriptureRepeatMode;
  toast: string | null;
  toastAction: { label: string; run: () => void } | null;
  setHydrated: (value: boolean) => void;
  setRepeatMode: (mode: RepeatMode) => void;
  setScriptureRepeatMode: (mode: ScriptureRepeatMode) => void;
  setLocale: (locale: Locale) => void;
  setPrimaryLocale: (locale: Locale) => void;
  setShowTranslation: (show: boolean) => void;
  setComparisonVersion: (id: string) => void;
  setReadingContent: (primaryLocale: Locale, showTranslation: boolean) => void;
  setFontSize: (size: number) => void;
  setLineHeight: (height: number) => void;
  setReadingFont: <K extends Locale>(
    language: K,
    font: ReadingFonts[K],
  ) => void;
  setChapter: (bookId: string, chapter: number, verse?: number) => void;
  openReadingPosition: (
    position: ReadingPosition,
    options?: { selectVerse?: boolean },
  ) => void;
  followNarration: (bookId: string, chapter: number, verse: number) => void;
  setFollowingNarration: (following: boolean) => void;
  setSelectedVerse: (verse: number) => void;
  setReaderChromeHidden: (hidden: boolean) => void;
  saveReadingPosition: (position: ReadingPosition) => void;
  resumeReading: () => void;
  setDailyGoal: (goal: number) => void;
  addWord: (
    word: string,
    meaning: string,
    reference: string,
    context: string,
    note?: string,
    language?: string,
  ) => boolean;
  removeWord: (id: string) => void;
  updateMeaning: (id: string, meaning: string) => void;
  updateWordDetails: (id: string, meaning: string, note: string) => void;
  reviewWord: (id: string, rating: ReviewRating) => void;
  startStudy: (mode: StudyMode) => boolean;
  advanceStudy: (mode: RecallMode, cursor: number) => void;
  revealStudy: (mode: RecallMode, cursor: number) => void;
  gradeStudy: (mode: RecallMode, cursor: number, rating: ReviewRating) => void;
  undoStudy: (mode: RecallMode) => void;
  startSpelling: (mode: RecallMode, choice: "missed" | "all") => void;
  submitSpelling: (mode: StudyMode, turn: number, input: string) => void;
  advanceSpelling: (mode: StudyMode, turn: number) => void;
  finishStudy: (mode: StudyMode, later?: boolean) => void;
  toggleBookmark: (key: string) => void;
  addSong: (song: CustomSong) => void;
  removeSong: (id: string) => void;
  toggleFavoriteHymn: (hymn: HymnReference) => void;
  createMusicPlaylist: (name: string) => string | null;
  renameMusicPlaylist: (id: string, name: string) => boolean;
  deleteMusicPlaylist: (id: string) => void;
  addPlaylistHymn: (id: string, hymn: HymnReference) => void;
  addPlaylistHymns: (id: string, hymns: HymnReference[]) => HymnReference[];
  removePlaylistHymn: (id: string, hymnId: string) => void;
  movePlaylistHymn: (id: string, hymnId: string, direction: -1 | 1) => void;
  notify: (message: string | null, action?: AppState["toastAction"]) => void;
}

function recordRecall(state: AppState, id: string, rating: ReviewRating) {
  const word = state.words.find((item) => item.id === id);
  if (!word) return state;
  const now = new Date();
  const updated = scheduleReview(word, rating, now, state.reviews);
  return {
    words: state.words.map((item) => (item.id === id ? updated : item)),
    reviews: [
      ...state.reviews,
      {
        wordId: id,
        rating,
        at: updated.memory?.lastReview ?? now.toISOString(),
      },
    ].slice(-5000),
  };
}

const studyModes = ["learn", "review", "spelling"] as const;
type PersistedAppState = Omit<
  AppState,
  | "hydrated"
  | "toast"
  | "toastAction"
  | "readingRequest"
  | "followingNarration"
  | "readerChromeHidden"
  | "activeStudyMode"
>;

// Scrolling and hymn progress rewrite frequently; coalesce those saves instead of
// serialising the whole library on every tick or pause.
const appStorage = createAppStorage<PersistedAppState>(undefined, {
  deferrableKeys: ["readingPosition", "recentReadings", "lastHymnPlayback"],
});

/** Persists any deferred reading position immediately (call when backgrounding). */
export const flushAppStorage = () => appStorage.flush();

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      hydrated: false,
      themePreference: "olive",
      setThemePreference: (themePreference) => set({ themePreference }),
      locale: "zh",
      primaryLocale: "zh",
      showTranslation: true,
      comparisonVersionId: null,
      fontSize: defaultReadingFontSize,
      lineHeight: 1.6,
      readingFonts: defaultReadingFonts,
      bookId: "psalms",
      chapter: 23,
      selectedVerse: 1,
      readerChromeHidden: false,
      readingPosition: { bookId: "psalms", chapter: 23, verse: 1, offset: 0 },
      readingRequest: null,
      followingNarration: false,
      recentReadings: [],
      dailyGoal: 10,
      showHomeVocabulary: true,
      setShowHomeVocabulary: (showHomeVocabulary) =>
        set({ showHomeVocabulary }),
      lastBackupAt: null,
      recordBackupExport: (at = new Date().toISOString()) =>
        set({ lastBackupAt: at }),
      restoreBackup: (data, mode) =>
        set((s) => {
          const restored =
            mode === "replace"
              ? replaceBackupState(data)
              : mergeBackupState(s as BackupSource, data);
          const selectedPlaylist = s.currentMusicPlaylist;
          const currentPlaylist =
            selectedPlaylist?.kind === "personal" &&
            !restored.musicPlaylists.some(
              (playlist) => playlist.id === selectedPlaylist.id,
            )
              ? null
              : selectedPlaylist;
          return {
            ...restored,
            studySessions: { learn: null, review: null, spelling: null },
            activeStudyMode: null,
            readingRequest: null,
            currentMusicPlaylist: currentPlaylist,
          };
        }),
      words: [],
      reviews: [],
      activeStudyMode: null,
      setActiveStudyMode: (activeStudyMode) => set({ activeStudyMode }),
      studySessions: { learn: null, review: null, spelling: null },
      spellingAttempts: [],
      pendingSpellingIds: [],
      bookmarks: [],
      readChapters: {},
      songs: [],
      favoriteHymns: [],
      recentHymns: [],
      lastHymnPlayback: null,
      rememberHymn: ({ id, title }, playedAt = Date.now()) =>
        set((s) => ({
          recentHymns: [
            { id, title, playedAt },
            ...s.recentHymns.filter((h) => h.id !== id),
          ].slice(0, 60),
        })),
      saveLastHymnPlayback: (playback) => {
        const sanitized = sanitizeLastHymnPlayback(playback);
        if (sanitized) set({ lastHymnPlayback: sanitized });
      },
      musicPlaylists: [],
      currentMusicPlaylist: null,
      setCurrentMusicPlaylist: (currentMusicPlaylist) =>
        set({ currentMusicPlaylist }),
      repeatMode: "off",
      scriptureRepeatMode: "off",
      toast: null,
      toastAction: null,
      setHydrated: (hydrated) => set({ hydrated }),
      setRepeatMode: (repeatMode) => set({ repeatMode }),
      setScriptureRepeatMode: (scriptureRepeatMode) =>
        set({ scriptureRepeatMode }),
      setLocale: (locale) => set({ locale }),
      setPrimaryLocale: (primaryLocale) => set({ primaryLocale }),
      setShowTranslation: (showTranslation) => set({ showTranslation }),
      setComparisonVersion: (comparisonVersionId) =>
        set({ comparisonVersionId }),
      setReadingContent: (primaryLocale, showTranslation) =>
        set({ primaryLocale, showTranslation }),
      setFontSize: (fontSize) =>
        set({ fontSize: restoreReadingFontSize(fontSize) }),
      setLineHeight: (lineHeight) => set({ lineHeight }),
      setReadingFont: (language, font) =>
        set((state) => ({
          readingFonts: restoreReadingFonts({
            ...state.readingFonts,
            [language]: font,
          }),
        })),
      setChapter: (bookId, chapter, verse = 1) =>
        get().openReadingPosition({ bookId, chapter, verse, offset: 0 }),
      openReadingPosition: (position, options) =>
        set((state) => {
          const previous =
            state.readingPosition.bookId === state.bookId &&
            state.readingPosition.chapter === state.chapter
              ? state.readingPosition
              : {
                  bookId: state.bookId,
                  chapter: state.chapter,
                  verse: Math.max(1, state.selectedVerse),
                  offset: 0,
                };
          return {
            bookId: position.bookId,
            chapter: position.chapter,
            selectedVerse: options?.selectVerse === false ? 0 : position.verse,
            readingRequest: { ...position },
            followingNarration: false,
            recentReadings: rememberReadingPosition(
              rememberReadingPosition(state.recentReadings, previous),
              position,
            ),
          };
        }),
      followNarration: (bookId, chapter, verse) => {
        get().openReadingPosition({ bookId, chapter, verse, offset: 0 });
        set({ followingNarration: true });
      },
      setFollowingNarration: (followingNarration) =>
        set({ followingNarration }),
      setSelectedVerse: (selectedVerse) => set({ selectedVerse }),
      setReaderChromeHidden: (readerChromeHidden) =>
        set({ readerChromeHidden }),
      saveReadingPosition: (readingPosition) =>
        set((state) => ({
          readingPosition,
          recentReadings: rememberReadingPosition(
            state.recentReadings,
            readingPosition,
          ),
        })),
      resumeReading: () => {
        get().openReadingPosition(get().readingPosition);
      },
      setDailyGoal: (dailyGoal) => set({ dailyGoal }),
      addWord: (
        word,
        meaning,
        reference,
        context,
        note = "",
        language = "en",
      ) => {
        const normalized = normalizeWord(word);
        const id = vocabularyWordId(normalized, language);
        if (!normalized || get().words.some((w) => w.id === id)) return false;
        set((s) => ({
          words: [
            {
              ...createWord(
                normalized,
                meaning,
                reference,
                context,
                undefined,
                language,
              ),
              note: note.trim(),
            },
            ...s.words,
          ],
        }));
        return true;
      },
      removeWord: (id) =>
        set((s) => {
          const studySessions = { ...s.studySessions };
          for (const mode of studyModes) {
            const session = studySessions[mode];
            if (session) studySessions[mode] = removeFromStudy(session, id);
          }
          return {
            words: s.words.filter((w) => w.id !== id),
            studySessions,
            pendingSpellingIds: s.pendingSpellingIds.filter(
              (wordId) => wordId !== id,
            ),
          };
        }),
      updateMeaning: (id, meaning) =>
        set((s) => ({
          words: s.words.map((w) => (w.id === id ? { ...w, meaning } : w)),
        })),
      updateWordDetails: (id, meaning, note) =>
        set((s) => ({
          words: s.words.map((word) =>
            word.id === id
              ? { ...word, meaning: meaning.trim(), note: note.trim() }
              : word,
          ),
        })),
      reviewWord: (id, rating) => set((s) => recordRecall(s, id, rating)),
      startStudy: (mode) => {
        const state = get();
        if (state.studySessions[mode]) return true;
        let session: StudySession;
        if (mode === "spelling") {
          const ids = state.pendingSpellingIds.slice(0, STUDY_BATCH_SIZE);
          if (!ids.length) return false;
          session = {
            steps: [],
            cursor: 0,
            ratings: {},
            revealed: false,
            spelling: startSpelling(ids),
          };
        } else {
          const plan = getStudyPlan(
            state.words,
            state.reviews,
            state.dailyGoal,
          );
          const words = (mode === "learn" ? plan.newWords : plan.review).slice(
            0,
            STUDY_BATCH_SIZE,
          );
          if (!words.length) return false;
          session = createStudySession(mode, words);
        }
        set({ studySessions: { ...state.studySessions, [mode]: session } });
        return true;
      },
      advanceStudy: (mode, cursor) =>
        set((s) => {
          const session = s.studySessions[mode];
          if (!session) return s;
          const next = advanceStudy(session, cursor);
          return next === session
            ? s
            : { studySessions: { ...s.studySessions, [mode]: next } };
        }),
      revealStudy: (mode, cursor) =>
        set((s) => {
          const session = s.studySessions[mode];
          if (!session) return s;
          const next = revealStudy(session, cursor);
          return next === session
            ? s
            : { studySessions: { ...s.studySessions, [mode]: next } };
        }),
      gradeStudy: (mode, cursor, rating) =>
        set((s) => {
          const session = s.studySessions[mode];
          const step = session?.steps[cursor];
          if (!session || !step) return s;
          const next = gradeStudy(session, cursor, rating);
          if (next === session) return s;
          const previousWord = s.words.find((item) => item.id === step.wordId);
          const previousRating = session.ratings[step.wordId];
          const recalled = recordRecall(s, step.wordId, rating);
          const reviewAt = recalled.reviews[recalled.reviews.length - 1]?.at;
          const nextSession: StudySession =
            previousWord && reviewAt
              ? {
                  ...next,
                  undo: [
                    ...(next.undo ?? []),
                    {
                      cursor,
                      word: previousWord,
                      previousRating,
                      reviewAt,
                    },
                  ],
                }
              : next;
          return {
            ...recalled,
            studySessions: { ...s.studySessions, [mode]: nextSession },
          };
        }),
      undoStudy: (mode) =>
        set((s) => {
          const session = s.studySessions[mode];
          if (!session) return s;
          const undone = undoStudy(session);
          if (!undone) return s;
          const { entry, session: nextSession } = undone;
          let reviewIndex = -1;
          for (let i = s.reviews.length - 1; i >= 0; i--) {
            if (
              s.reviews[i].wordId === entry.word.id &&
              s.reviews[i].at === entry.reviewAt
            ) {
              reviewIndex = i;
              break;
            }
          }
          const reviews =
            reviewIndex >= 0
              ? [
                  ...s.reviews.slice(0, reviewIndex),
                  ...s.reviews.slice(reviewIndex + 1),
                ]
              : s.reviews;
          const words = s.words.map((word) =>
            word.id === entry.word.id ? entry.word : word,
          );
          return {
            words,
            reviews,
            studySessions: { ...s.studySessions, [mode]: nextSession },
          };
        }),
      startSpelling: (mode, choice) =>
        set((s) => {
          const session = s.studySessions[mode];
          if (
            !session ||
            session.spelling ||
            session.cursor < session.steps.length
          )
            return s;
          const ids = Object.entries(session.ratings)
            .filter(([, rating]) => choice === "all" || rating === "again")
            .map(([id]) => id);
          const available = new Set(
            s.words.filter(canSpell).map((word) => word.id),
          );
          const queue = ids.filter((id) => available.has(id));
          if (!queue.length) return s;
          return {
            studySessions: {
              ...s.studySessions,
              [mode]: { ...session, spelling: startSpelling(queue) },
            },
          };
        }),
      submitSpelling: (mode, turn, input) =>
        set((s) => {
          const session = s.studySessions[mode];
          const spelling = session?.spelling;
          const word = s.words.find(({ id }) => id === spelling?.queue[0]);
          if (!session || !spelling || !word || spelling.turn !== turn)
            return s;
          const next = submitSpelling(spelling, word.id, word.word, input);
          if (!next.feedback || next === spelling) return s;
          return {
            studySessions: {
              ...s.studySessions,
              [mode]: { ...session, spelling: next },
            },
            spellingAttempts: [
              ...s.spellingAttempts,
              {
                wordId: word.id,
                at: new Date().toISOString(),
                status: next.feedback.status,
              },
            ].slice(-5000),
          };
        }),
      advanceSpelling: (mode, turn) =>
        set((s) => {
          const session = s.studySessions[mode];
          const spelling = session?.spelling;
          const id = spelling?.queue[0];
          if (!session || !spelling || !id || spelling.turn !== turn) return s;
          const next = advanceSpelling(spelling, id);
          if (next === spelling) return s;
          const pendingSpellingIds = next.deferred.includes(id)
            ? [...new Set([...s.pendingSpellingIds, id])]
            : next.mastered.includes(id)
              ? s.pendingSpellingIds.filter((wordId) => wordId !== id)
              : s.pendingSpellingIds;
          return {
            pendingSpellingIds,
            studySessions: {
              ...s.studySessions,
              [mode]: { ...session, spelling: next },
            },
          };
        }),
      finishStudy: (mode, later) =>
        set((s) => {
          const session = s.studySessions[mode];
          if (
            !session ||
            session.cursor < session.steps.length ||
            (!later && session.spelling?.queue.length)
          )
            return s;
          const spelling = session.spelling;
          const confirmed =
            spelling?.feedback?.status === "independent"
              ? spelling.queue[0]
              : null;
          const missed = !later
            ? []
            : spelling
              ? spelling.queue.filter((id) => id !== confirmed)
              : s.words
                  .filter(
                    (word) =>
                      canSpell(word) && session.ratings[word.id] === "again",
                  )
                  .map((word) => word.id);
          return {
            studySessions: { ...s.studySessions, [mode]: null },
            pendingSpellingIds: [
              ...new Set([
                ...s.pendingSpellingIds.filter((id) => id !== confirmed),
                ...missed,
              ]),
            ],
          };
        }),
      toggleBookmark: (key) =>
        set((s) => ({
          bookmarks: s.bookmarks.includes(key)
            ? s.bookmarks.filter((k) => k !== key)
            : [...s.bookmarks, key],
        })),
      addSong: (song) => set((s) => ({ songs: [...s.songs, song] })),
      removeSong: (id) =>
        set((s) => ({
          songs: s.songs.filter((t) => t.id !== id),
          lastHymnPlayback:
            s.lastHymnPlayback?.id === id ? null : s.lastHymnPlayback,
        })),
      toggleFavoriteHymn: (hymn) =>
        set((s) => ({
          favoriteHymns: s.favoriteHymns.some((item) => item.id === hymn.id)
            ? s.favoriteHymns.filter((item) => item.id !== hymn.id)
            : addHymnReference(s.favoriteHymns, hymn),
        })),
      createMusicPlaylist: (value) => {
        const name = playlistName(value);
        if (!name) return null;
        const id = `playlist-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        set((s) => ({
          musicPlaylists: [...s.musicPlaylists, { id, name, hymns: [] }],
          currentMusicPlaylist: { kind: "personal", id },
        }));
        return id;
      },
      renameMusicPlaylist: (id, value) => {
        const name = playlistName(value);
        if (!name || !get().musicPlaylists.some((p) => p.id === id))
          return false;
        set((s) => ({
          musicPlaylists: s.musicPlaylists.map((p) =>
            p.id === id ? { ...p, name } : p,
          ),
        }));
        return true;
      },
      deleteMusicPlaylist: (id) =>
        set((s) => ({
          musicPlaylists: s.musicPlaylists.filter((p) => p.id !== id),
          currentMusicPlaylist:
            s.currentMusicPlaylist?.kind === "personal" &&
            s.currentMusicPlaylist.id === id
              ? null
              : s.currentMusicPlaylist,
        })),
      addPlaylistHymn: (id, hymn) => {
        get().addPlaylistHymns(id, [hymn]);
      },
      addPlaylistHymns: (id, hymns) => {
        const playlist = get().musicPlaylists.find((item) => item.id === id);
        if (!playlist) return [];
        const included = new Set(playlist.hymns.map((hymn) => hymn.id));
        const added: HymnReference[] = [];
        for (const { id: hymnId, title } of hymns) {
          if (included.has(hymnId)) continue;
          added.push({ id: hymnId, title });
          included.add(hymnId);
        }
        if (added.length)
          set((s) => ({
            musicPlaylists: s.musicPlaylists.map((item) =>
              item.id === id
                ? { ...item, hymns: [...item.hymns, ...added] }
                : item,
            ),
          }));
        return added;
      },
      removePlaylistHymn: (id, hymnId) =>
        set((s) => ({
          musicPlaylists: s.musicPlaylists.map((p) =>
            p.id === id
              ? { ...p, hymns: p.hymns.filter((hymn) => hymn.id !== hymnId) }
              : p,
          ),
        })),
      movePlaylistHymn: (id, hymnId, direction) =>
        set((s) => ({
          musicPlaylists: s.musicPlaylists.map((p) =>
            p.id === id
              ? { ...p, hymns: moveHymnReference(p.hymns, hymnId, direction) }
              : p,
          ),
        })),
      notify: (toast, toastAction = null) => set({ toast, toastAction }),
    }),
    {
      name: "selah-library-v1",
      version: 1,
      // Older payloads are normalised by `merge`; add a step here when the
      // persisted shape changes incompatibly.
      migrate: (persisted) => persisted as PersistedAppState,
      storage: appStorage,
      partialize: ({
        hydrated,
        toast,
        toastAction,
        readingRequest,
        followingNarration,
        readerChromeHidden,
        activeStudyMode,
        ...state
      }) => state,
      merge: (persisted, current) => {
        const { readingMode, audioLocale, ...saved } = (persisted ??
          {}) as Partial<AppState> & {
          readingMode?: ReadingMode;
          audioLocale?: Locale;
        };
        const readingPosition = saved.readingPosition ?? {
          bookId: saved.bookId ?? current.bookId,
          chapter: saved.chapter ?? current.chapter,
          verse: Math.max(1, saved.selectedVerse ?? current.selectedVerse),
          offset: 0,
        };
        return {
          ...current,
          ...saved,
          repeatMode:
            saved.repeatMode === "verse" ||
            saved.repeatMode === "chapter" ||
            saved.repeatMode === "shuffle"
              ? saved.repeatMode
              : "off",
          scriptureRepeatMode:
            saved.scriptureRepeatMode === "verse" ||
            saved.scriptureRepeatMode === "chapter"
              ? saved.scriptureRepeatMode
              : "off",
          ...restoreMusicLibrary(saved.favoriteHymns, saved.musicPlaylists),
          recentHymns: restoreRecentHymns(saved.recentHymns),
          lastHymnPlayback: restoreLastHymnPlayback(saved.lastHymnPlayback),
          currentMusicPlaylist: restorePlaylistSelection(
            saved.currentMusicPlaylist,
          ),
          themePreference: restoreThemePreference(saved.themePreference),
          readingFonts: restoreReadingFonts(saved.readingFonts),
          fontSize: restoreReadingFontSize(saved.fontSize),
          primaryLocale:
            saved.primaryLocale ??
            (readingMode === "en" || readingMode === "zh"
              ? readingMode
              : (audioLocale ?? current.primaryLocale)),
          showTranslation:
            saved.showTranslation ??
            (readingMode
              ? readingMode === "parallel"
              : current.showTranslation),
          comparisonVersionId:
            typeof saved.comparisonVersionId === "string"
              ? saved.comparisonVersionId
              : null,
          showHomeVocabulary:
            typeof saved.showHomeVocabulary === "boolean"
              ? saved.showHomeVocabulary
              : true,
          lastBackupAt:
            typeof saved.lastBackupAt === "string" ? saved.lastBackupAt : null,
          readingRequest: null,
          followingNarration: false,
          readerChromeHidden: false,
          activeStudyMode: null,
          readingPosition,
          recentReadings: saved.recentReadings?.slice(0, 6) ?? [
            readingPosition,
          ],
        };
      },
      onRehydrateStorage: () => (state, error) => {
        useAppStore.setState({ hydrated: true });
        if (error || appStorageRecovery.readFailed)
          useAppStore.setState({
            toast: "无法读取本地资料，为保护原数据本次改动不会保存 / Could not load saved data; changes will not be saved.",
          });
        else if (appStorageRecovery.backupKey)
          useAppStore.setState({
            toast: "本地资料已损坏，已保留备份并重新开始 / Saved data was corrupted; a backup was kept.",
          });
      },
    },
  ),
);
