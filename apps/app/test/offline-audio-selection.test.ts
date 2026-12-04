import { expect, it } from "vitest";
import type {
  ChapterDownload,
  HymnDownload,
} from "../src/domain/offline-audio";
import {
  filterDownloadedHymns,
  initialOfflineAudioTab,
  summarizeOfflineProgress,
} from "../src/domain/offline-audio-selection";

const song: HymnDownload = {
  kind: "hymn",
  key: "hymn:grace",
  hymn: {
    id: "grace",
    titleZh: "奇异恩典",
    titleEn: "Amazing Grace",
    subtitleZh: "合唱",
    subtitleEn: "Choir",
    duration: 60,
    audioPath: "/grace.mp3",
    enabled: true,
  },
  status: "complete",
  files: [],
};
const genesis: ChapterDownload = {
  key: "genesis:1:zh",
  locale: "zh",
  bookId: "genesis",
  chapter: 1,
  recording: { path: "/genesis.mp3", duration: 60, segments: [] },
  files: [{ path: "/genesis.mp3", size: 100, sha256: "recording" }],
  status: "downloading",
};

it("finds both title languages and includes matching unfinished songs", () => {
  const failed = {
    ...song,
    key: "hymn:other",
    hymn: { ...song.hymn, id: "other", titleZh: "晨光", titleEn: "Morning" },
    status: "failed" as const,
  };
  const entries = [song, failed];
  expect(filterDownloadedHymns(entries, "  aMaZiNg  ")).toEqual([song]);
  expect(filterDownloadedHymns(entries, " 恩典 ")).toEqual([song]);
  expect(filterDownloadedHymns(entries, "morning")).toEqual([failed]);
  expect(filterDownloadedHymns(entries, "Choir")).toEqual([]);
  expect(filterDownloadedHymns(entries, "  ")).toEqual(entries);
});

it("shows ordered progress for active categories and credits bytes already transferred", () => {
  const waiting = {
    ...song,
    key: "hymn:waiting",
    files: [{ path: "/waiting.mp3", size: 100, sha256: "waiting" }],
    status: "waiting" as const,
  };
  const english = {
    ...genesis,
    key: "genesis:1:en",
    locale: "en" as const,
    files: [{ path: "/genesis-en.mp3", size: 100, sha256: "english" }],
    status: "queued" as const,
  };
  const paused = { ...genesis, key: "genesis:2:zh", status: "paused" as const };
  const chapters = Object.fromEntries(
    [genesis, song, waiting, english, paused].map((entry) => [
      entry.key,
      entry,
    ]),
  );
  expect(
    summarizeOfflineProgress({
      chapters,
      assets: {},
      transfers: { "/genesis.mp3": 50 },
    }),
  ).toEqual({
    categories: [
      { tab: "hymns", complete: 1, total: 2 },
      { tab: "zh", complete: 0, total: 1 },
      { tab: "en", complete: 0, total: 1 },
    ],
    value: 1.5 / 4,
  });
});

it("hides progress when all downloads are complete, paused, or failed", () => {
  expect(
    summarizeOfflineProgress({
      chapters: {
        [song.key]: song,
        [genesis.key]: { ...genesis, status: "failed" },
      },
      assets: {},
      transfers: { "/genesis.mp3": 50 },
    }),
  ).toEqual({ categories: [], value: 0 });
});

it("opens the routed language or chapter ahead of the stored tab", () => {
  expect(initialOfflineAudioTab({ locale: "en" }, "hymns", "zh")).toBe("en");
  expect(initialOfflineAudioTab({ locale: "zh" }, "en", "en")).toBe("zh");
  expect(
    initialOfflineAudioTab({ bookId: "genesis", chapter: "1" }, "hymns", "zh"),
  ).toBe("zh");
  expect(initialOfflineAudioTab({}, "hymns", "en")).toBe("hymns");
  expect(initialOfflineAudioTab({ locale: ["en"] }, "obsolete", "zh")).toBe(
    "zh",
  );
});
