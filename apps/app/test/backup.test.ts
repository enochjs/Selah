import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { draw, press, resetUI, ui } from "./helpers/learning-ui";

const fileAdapter = vi.hoisted(() => ({
  exportBackupFile: vi.fn(),
  pickBackupFile: vi.fn(),
}));

vi.mock("../src/features/backup/backup-file", () => ({
  exportBackupFile: fileAdapter.exportBackupFile,
  pickBackupFile: fileAdapter.pickBackupFile,
}));

import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  backupFilename,
  backupReminderState,
  createBackupFile,
  mergeBackupState,
  parseBackupFile,
  replaceBackupState,
  type BackupSource,
} from "../src/domain/backup";
import { createWord } from "../src/domain/vocabulary";
import { shouldShowHomeVocabulary } from "../src/domain/word-study";
import { BackupScreen } from "../src/features/backup/BackupScreen";
import { useAppStore } from "../src/state/app-store";

function makeSource(overrides: Partial<BackupSource> = {}): BackupSource {
  return {
    themePreference: "olive",
    locale: "zh",
    primaryLocale: "zh",
    showTranslation: true,
    comparisonVersionId: null,
    fontSize: 18,
    lineHeight: 1.6,
    readingFonts: { zh: "noto-serif-sc", en: "lora" },
    dailyGoal: 10,
    showHomeVocabulary: true,
    repeatMode: "off",
    scriptureRepeatMode: "off",
    readingPosition: { bookId: "psalms", chapter: 23, verse: 1, offset: 0 },
    recentReadings: [{ bookId: "psalms", chapter: 23, verse: 1, offset: 0 }],
    bookmarks: [],
    readChapters: {},
    words: [],
    reviews: [],
    spellingAttempts: [],
    pendingSpellingIds: [],
    favoriteHymns: [],
    musicPlaylists: [],
    recentHymns: [],
    ...overrides,
  };
}

beforeEach(() => {
  resetUI();
  fileAdapter.exportBackupFile.mockReset();
  fileAdapter.pickBackupFile.mockReset();
  useAppStore.setState(useAppStore.getInitialState(), true);
});

describe("backup domain", () => {
  it("starts new installations with an empty vocabulary and Home visibility enabled", () => {
    const initial = useAppStore.getInitialState();
    expect(initial.words).toEqual([]);
    expect(initial.showHomeVocabulary).toBe(true);
    expect(initial.lastBackupAt).toBeNull();
    expect(shouldShowHomeVocabulary(0, true)).toBe(false);
    expect(shouldShowHomeVocabulary(1, true)).toBe(true);
    expect(shouldShowHomeVocabulary(3, false)).toBe(false);
  });

  it("round-trips a backup file with accurate summary counts", () => {
    const grace = {
      ...createWord(
        "grace",
        "恩典",
        "John 1:16",
        "Out of his fullness we have all received grace.",
        new Date("2026-11-01T08:00:00Z"),
      ),
      note: "每天的恩典",
    };
    const source = makeSource({
      themePreference: "mist",
      comparisonVersionId: "tha-kjv",
      showHomeVocabulary: false,
      readingPosition: { bookId: "john", chapter: 3, verse: 16, offset: 40 },
      bookmarks: ["john:3:16", "psalms:23:1"],
      readChapters: { john: ["3"] },
      words: [grace],
      reviews: [
        { wordId: grace.id, rating: "good", at: "2026-11-02T08:00:00Z" },
      ],
      spellingAttempts: [
        {
          wordId: grace.id,
          at: "2026-11-02T08:05:00Z",
          status: "independent",
        },
      ],
      pendingSpellingIds: [grace.id],
      favoriteHymns: [{ id: "hymn-1", title: "奇异恩典" }],
      musicPlaylists: [
        {
          id: "pl-1",
          name: "晨间赞美",
          hymns: [{ id: "hymn-1", title: "奇异恩典" }],
        },
      ],
      recentHymns: [{ id: "hymn-1", title: "奇异恩典", playedAt: 1733000000 }],
    });

    const exportedAt = new Date("2026-12-02T10:30:00Z");
    const file = createBackupFile(source, exportedAt);
    expect(backupFilename(exportedAt)).toMatch(/^selah-backup-\d{4}-\d{2}-\d{2}\.json$/);

    const parsed = parseBackupFile(JSON.stringify(file));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.summary).toEqual({
      exportedAt: "2026-12-02T10:30:00.000Z",
      wordCount: 1,
      reviewCount: 1,
      bookmarkCount: 2,
      favoriteHymnCount: 1,
      playlistCount: 1,
      playlistHymnCount: 1,
      totalItems: 5,
    });
    expect(parsed.backup.data.preferences.themePreference).toBe("mist");
    expect(parsed.backup.data.preferences.showHomeVocabulary).toBe(false);
    expect(parsed.backup.data.vocabulary.words[0].note).toBe("每天的恩典");
  });

  it("rejects malformed, foreign, newer-version, and incomplete backup payloads", () => {
    expect(parseBackupFile("{not json")).toEqual({
      ok: false,
      error: "invalid-json",
    });
    expect(parseBackupFile(JSON.stringify({ format: "other", version: 1 }))).toEqual({
      ok: false,
      error: "unsupported-format",
    });
    expect(
      parseBackupFile(
        JSON.stringify({
          format: BACKUP_FORMAT,
          version: BACKUP_VERSION + 1,
          data: {},
        }),
      ),
    ).toEqual({
      ok: false,
      error: "unsupported-version",
    });
    expect(
      parseBackupFile(
        JSON.stringify({
          format: BACKUP_FORMAT,
          version: BACKUP_VERSION,
          data: { preferences: {} },
        }),
      ),
    ).toEqual({
      ok: false,
      error: "invalid-data",
    });
  });

  it("merges records without losing notes, playlists, or newer review progress while preserving current preferences", () => {
    const currentGrace = {
      ...createWord("grace", "恩典", "John 1:16", "Grace."),
      note: "本地笔记",
      repetitions: 1,
    };
    const backupGrace = {
      ...createWord("grace", "恩典", "John 1:16", "Grace."),
      repetitions: 4,
      dueAt: "2026-12-10T00:00:00Z",
    };
    const backupPeace = createWord("peace", "平安", "John 14:27", "Peace.");

    const current = makeSource({
      themePreference: "olive",
      readingPosition: { bookId: "romans", chapter: 8, verse: 1, offset: 12 },
      bookmarks: ["romans:8:1"],
      words: [currentGrace],
      reviews: [
        { wordId: "grace", rating: "good", at: "2026-11-01T08:00:00Z" },
      ],
      favoriteHymns: [{ id: "h1", title: "恩典够用" }],
      musicPlaylists: [
        {
          id: "local-pl",
          name: "晨间赞美",
          hymns: [{ id: "h1", title: "恩典够用" }],
        },
      ],
    });

    const backup = createBackupFile(
      makeSource({
        themePreference: "night",
        readingPosition: { bookId: "john", chapter: 1, verse: 1, offset: 0 },
        bookmarks: ["romans:8:1", "john:1:1"],
        words: [backupGrace, backupPeace],
        reviews: [
          { wordId: "grace", rating: "good", at: "2026-11-01T08:00:00Z" },
          { wordId: "grace", rating: "easy", at: "2026-11-05T08:00:00Z" },
        ],
        favoriteHymns: [
          { id: "h1", title: "恩典够用" },
          { id: "h2", title: "奇异恩典" },
        ],
        musicPlaylists: [
          {
            id: "old-pl",
            name: "晨间赞美",
            hymns: [
              { id: "h1", title: "恩典够用" },
              { id: "h2", title: "奇异恩典" },
            ],
          },
        ],
      }),
    ).data;

    const merged = mergeBackupState(current, backup);
    expect(merged.themePreference).toBe("olive");
    expect(merged.readingPosition).toEqual({
      bookId: "romans",
      chapter: 8,
      verse: 1,
      offset: 12,
    });
    expect(merged.bookmarks).toEqual(["romans:8:1", "john:1:1"]);
    expect(merged.words.map((w) => w.id)).toEqual(["grace", "peace"]);
    expect(merged.words[0]).toMatchObject({
      id: "grace",
      repetitions: 4,
      note: "本地笔记",
    });
    expect(merged.reviews).toHaveLength(2);
    expect(merged.favoriteHymns.map((h) => h.id)).toEqual(["h1", "h2"]);
    expect(merged.musicPlaylists).toHaveLength(1);
    expect(merged.musicPlaylists[0].hymns.map((h) => h.id)).toEqual([
      "h1",
      "h2",
    ]);
  });

  it("adopts backup reading position when merging into a fresh device", () => {
    const fresh = makeSource();
    const backup = createBackupFile(
      makeSource({
        readingPosition: { bookId: "matthew", chapter: 5, verse: 3, offset: 0 },
      }),
    ).data;
    const merged = mergeBackupState(fresh, backup);
    expect(merged.readingPosition).toEqual({
      bookId: "matthew",
      chapter: 5,
      verse: 3,
      offset: 0,
    });
  });

  it("replaces records and preferences cleanly in replace mode", () => {
    const backup = createBackupFile(
      makeSource({
        themePreference: "night",
        locale: "en",
        showHomeVocabulary: false,
        readingPosition: { bookId: "john", chapter: 15, verse: 5, offset: 0 },
        bookmarks: ["john:15:5"],
      }),
    ).data;
    const replaced = replaceBackupState(backup);
    expect(replaced.themePreference).toBe("night");
    expect(replaced.locale).toBe("en");
    expect(replaced.showHomeVocabulary).toBe(false);
    expect(replaced.bookmarks).toEqual(["john:15:5"]);
    expect(replaced.bookId).toBe("john");
    expect(replaced.chapter).toBe(15);
    expect(replaced.selectedVerse).toBe(5);
  });

  it("computes gentle backup reminder thresholds accurately", () => {
    const now = new Date("2026-12-02T12:00:00Z");
    expect(
      backupReminderState(
        {
          wordCount: 19,
          bookmarkCount: 0,
          favoriteHymnCount: 0,
          playlistCount: 0,
          lastBackupAt: null,
        },
        now,
      ).overdue,
    ).toBe(false);
    expect(
      backupReminderState(
        {
          wordCount: 15,
          bookmarkCount: 5,
          favoriteHymnCount: 0,
          playlistCount: 0,
          lastBackupAt: null,
        },
        now,
      ).overdue,
    ).toBe(true);
    expect(
      backupReminderState(
        {
          wordCount: 25,
          bookmarkCount: 0,
          favoriteHymnCount: 0,
          playlistCount: 0,
          lastBackupAt: "2026-11-20T12:00:00Z",
        },
        now,
      ).overdue,
    ).toBe(false);
    expect(
      backupReminderState(
        {
          wordCount: 25,
          bookmarkCount: 0,
          favoriteHymnCount: 0,
          playlistCount: 0,
          lastBackupAt: "2026-10-30T12:00:00Z",
        },
        now,
      ).overdue,
    ).toBe(true);
  });
});

describe("BackupScreen UI", () => {
  it("exports a valid backup JSON file and records the backup timestamp", async () => {
    useAppStore
      .getState()
      .addWord("grace", "恩典", "John 1:16", "Full of grace.");
    useAppStore.getState().toggleBookmark("john:1:16");
    fileAdapter.exportBackupFile.mockResolvedValue(undefined);

    draw(React.createElement(BackupScreen));
    await press("导出我的记录");

    expect(fileAdapter.exportBackupFile).toHaveBeenCalledOnce();
    const [filename, content] = fileAdapter.exportBackupFile.mock.calls[0];
    expect(filename).toMatch(/^selah-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const parsed = parseBackupFile(content);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.summary.wordCount).toBe(1);
      expect(parsed.summary.bookmarkCount).toBe(1);
    }
    expect(useAppStore.getState().lastBackupAt).toBeTruthy();
  });

  it("previews a selected backup file and restores via merge or replace after confirmation", async () => {
    useAppStore
      .getState()
      .addWord("peace", "平安", "John 14:27", "Peace I leave with you.");
    const incoming = createBackupFile(
      makeSource({
        words: [createWord("grace", "恩典", "John 1:16", "Full of grace.")],
        bookmarks: ["psalms:23:1"],
        favoriteHymns: [{ id: "h-1", title: "奇异恩典" }],
      }),
      new Date("2026-12-01T08:00:00Z"),
    );
    fileAdapter.pickBackupFile.mockResolvedValue({
      name: "selah-backup-2026-12-01.json",
      text: JSON.stringify(incoming),
    });

    draw(React.createElement(BackupScreen));
    await press("选择备份文件");
    const previewHtml = draw(React.createElement(BackupScreen));
    expect(previewHtml).toContain("selah-backup-2026-12-01.json");
    expect(previewHtml).toContain("包含 1 个生词");
    expect(previewHtml).toContain("合并到现有记录（推荐）");

    await press("确认合并");
    expect(useAppStore.getState().words.map((w) => w.id)).toEqual([
      "peace",
      "grace",
    ]);
    expect(useAppStore.getState().bookmarks).toEqual(["psalms:23:1"]);

    // Now test replace mode on the same backup
    await press("选择备份文件");
    draw(React.createElement(BackupScreen));
    press("替换现有记录");
    draw(React.createElement(BackupScreen));
    await press("确认替换");
    expect(useAppStore.getState().words.map((w) => w.id)).toEqual(["grace"]);
  });

  it("shows a clear error message without altering records when an invalid file is selected", async () => {
    useAppStore
      .getState()
      .addWord("peace", "平安", "John 14:27", "Peace I leave with you.");
    fileAdapter.pickBackupFile.mockResolvedValue({
      name: "notes.json",
      text: JSON.stringify({ hello: "world" }),
    });

    draw(React.createElement(BackupScreen));
    await press("选择备份文件");
    const html = draw(React.createElement(BackupScreen));
    expect(html).toContain("这不是 Selah 的备份文件");
    expect(useAppStore.getState().words.map((w) => w.id)).toEqual(["peace"]);
    expect(ui.dialogs.some((dialog) => dialog.visible)).toBe(false);
  });
});
