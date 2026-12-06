import { beforeEach, expect, it, vi } from "vitest";

const storage = vi.hoisted(() => ({ saved: new Map<string, string>() }));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (key: string) => storage.saved.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      storage.saved.set(key, value);
    },
    removeItem: async (key: string) => {
      storage.saved.delete(key);
    },
  },
}));
import { useAppStore } from "../src/state/app-store";
import {
  isSameHymnPlaybackSource,
  resolveResumeHymnQueue,
  restoreLastHymnPlayback,
  resumeHymnPosition,
  sanitizeHymnPlaybackSource,
} from "../src/domain/music-library";
import type { AudioTrack } from "../src/domain/models";

const song = { id: "amazing-grace", title: "奇异恩典" };
const second = { id: "doxology", title: "三一颂" };
beforeEach(() => {
  storage.saved.clear();
  useAppStore.setState(useAppStore.getInitialState(), true);
});

it("favorites a server hymn by reference and toggles it without duplicating or storing audio", () => {
  useAppStore.getState().toggleFavoriteHymn(song);
  expect(useAppStore.getState().favoriteHymns).toEqual([song]);
  useAppStore.getState().toggleFavoriteHymn({ ...song, title: "Updated" });
  expect(useAppStore.getState().favoriteHymns).toEqual([]);
});

it("creates, renames and deletes personal playlists without changing favorites or other playlists", () => {
  const store = useAppStore.getState();
  expect(store.createMusicPlaylist("   ")).toBeNull();
  expect(store.createMusicPlaylist("a".repeat(61))).toBeNull();
  const id = store.createMusicPlaylist("  晨间赞美  ")!;
  const other = store.createMusicPlaylist("夜间")!;
  expect(id).not.toBe(other);
  store.toggleFavoriteHymn(song);
  store.addPlaylistHymn(id, song);
  store.addPlaylistHymn(id, song);
  store.addPlaylistHymn(other, song);
  expect(useAppStore.getState().musicPlaylists[0]).toMatchObject({
    id,
    name: "晨间赞美",
    hymns: [song],
  });
  expect(store.renameMusicPlaylist(id, " ")).toBe(false);
  expect(store.renameMusicPlaylist(id, "静心")).toBe(true);
  expect(useAppStore.getState().musicPlaylists[0].name).toBe("静心");
  store.deleteMusicPlaylist(id);
  expect(useAppStore.getState().musicPlaylists.map((p) => p.id)).toEqual([
    other,
  ]);
  expect(useAppStore.getState().favoriteHymns).toEqual([song]);
});

it("reorders and removes songs only inside the target playlist, including unavailable references", () => {
  const store = useAppStore.getState();
  const id = store.createMusicPlaylist("Test")!;
  store.addPlaylistHymn(id, song);
  store.addPlaylistHymn(id, second);
  store.movePlaylistHymn(id, second.id, -1);
  expect(useAppStore.getState().musicPlaylists[0].hymns).toEqual([
    second,
    song,
  ]);
  store.movePlaylistHymn(id, second.id, -1);
  store.movePlaylistHymn(id, "missing", 1);
  expect(useAppStore.getState().musicPlaylists[0].hymns).toEqual([
    second,
    song,
  ]);
  store.removePlaylistHymn(id, song.id);
  expect(useAppStore.getState().musicPlaylists[0].hymns).toEqual([second]);
});

it("persists the music library across hydration without changing existing local music or study data", async () => {
  const store = useAppStore.getState();
  store.addSong({
    id: "old",
    title: "旧录音",
    uri: "library:old",
    addedAt: "2026-10-25",
  });
  store.toggleBookmark("john:3:16");
  const id = store.createMusicPlaylist("Praise")!;
  store.toggleFavoriteHymn(song);
  store.addPlaylistHymn(id, second);
  const serialized = storage.saved.get("selah-library-v1")!;
  useAppStore.setState(useAppStore.getInitialState(), true);
  storage.saved.set("selah-library-v1", serialized);
  await useAppStore.persist.rehydrate();
  expect(useAppStore.getState().favoriteHymns).toEqual([song]);
  expect(useAppStore.getState().musicPlaylists[0]).toMatchObject({
    id,
    hymns: [second],
  });
  expect(useAppStore.getState().songs[0].uri).toBe("library:old");
  expect(useAppStore.getState().bookmarks).toEqual(["john:3:16"]);
});

it("merges legacy version-one data with empty new collections and retains saved unavailable songs", () => {
  const merge = useAppStore.persist.getOptions().merge!;
  const legacy = {
    songs: [{ id: "old", uri: "library:old" }],
    words: [],
    bookmarks: ["john:3:16"],
  };
  const next = merge(legacy, useAppStore.getInitialState());
  expect(next.favoriteHymns).toEqual([]);
  expect(next.musicPlaylists).toEqual([]);
  expect(next.songs).toEqual(legacy.songs);
  const restored = merge(
    {
      favoriteHymns: [song, song],
      musicPlaylists: [{ id: "p", name: "P", hymns: [second] }],
    },
    next,
  );
  expect(restored.favoriteHymns).toEqual([song]);
  expect(restored.musicPlaylists[0].hymns).toEqual([second]);
});

it("adds a batch in selection order while keeping previous songs and rejecting duplicates", () => {
  const store = useAppStore.getState();
  const id = store.createMusicPlaylist("合唱")!;
  store.addPlaylistHymn(id, song);
  expect(store.addPlaylistHymns(id, [second, song, second])).toEqual([second]);
  expect(useAppStore.getState().musicPlaylists[0].hymns).toEqual([
    song,
    second,
  ]);
});

it("persists the most recently heard recording once per song after repeat listens", async () => {
  const store = useAppStore.getState();
  store.rememberHymn(song, 100);
  store.rememberHymn(second, 200);
  store.rememberHymn(song, 300);
  const serialized = storage.saved.get("selah-library-v1")!;
  useAppStore.setState(useAppStore.getInitialState(), true);
  storage.saved.set("selah-library-v1", serialized);
  await useAppStore.persist.rehydrate();
  expect(useAppStore.getState().recentHymns).toEqual([
    { ...song, playedAt: 300 },
    { ...second, playedAt: 200 },
  ]);
});

it("persists and restores lastHymnPlayback, clamps durations, and cleans up removed local songs", async () => {
  const store = useAppStore.getState();
  store.saveLastHymnPlayback({
    id: song.id,
    title: song.title,
    position: 83.24,
    duration: 245.67,
    queueIds: [song.id, second.id, song.id],
    repeat: "shuffle",
    rate: 1.25,
    volume: 0.65,
    updatedAt: 500,
  });
  await useAppStore.persist.getOptions().storage;
  // Trigger immediate write via a non-deferrable key or flush
  const { flushAppStorage } = await import("../src/state/app-store");
  await flushAppStorage();
  const serialized = storage.saved.get("selah-library-v1")!;
  useAppStore.setState(useAppStore.getInitialState(), true);
  storage.saved.set("selah-library-v1", serialized);
  await useAppStore.persist.rehydrate();
  expect(useAppStore.getState().lastHymnPlayback).toEqual({
    id: song.id,
    title: song.title,
    position: 83.2,
    duration: 245.7,
    queueIds: [song.id, second.id],
    repeat: "shuffle",
    rate: 1.25,
    volume: 0.65,
    updatedAt: 500,
  });

  // Removing a legacy local song clears lastHymnPlayback if it was that song
  useAppStore.getState().addSong({
    id: "local-1",
    title: "本地歌",
    uri: "library:local-1",
    addedAt: "2026-11-01",
  });
  useAppStore.getState().saveLastHymnPlayback({
    id: "local-1",
    title: "本地歌",
    position: 12,
    updatedAt: 600,
  });
  useAppStore.getState().removeSong("local-1");
  expect(useAppStore.getState().lastHymnPlayback).toBeNull();
});

it("validates corrupt lastHymnPlayback records, handles near-EOF resume, and restores saved queues", () => {
  expect(restoreLastHymnPlayback(null)).toBeNull();
  expect(
    restoreLastHymnPlayback({
      id: "a",
      title: "A",
      position: -5,
      updatedAt: 100,
    }),
  ).toBeNull();
  expect(
    restoreLastHymnPlayback({
      id: "a",
      title: "A",
      position: 300,
      duration: 200,
      updatedAt: 100,
    }),
  ).toEqual({
    id: "a",
    title: "A",
    position: 200,
    duration: 200,
    updatedAt: 100,
  });

  expect(resumeHymnPosition(83, 240)).toBe(83);
  expect(resumeHymnPosition(239, 240)).toBe(0);
  expect(resumeHymnPosition(240, 240)).toBe(0);
  expect(resumeHymnPosition(-1, 240)).toBe(0);

  const catalog: AudioTrack[] = [
    {
      id: "a",
      title: "A",
      subtitle: "",
      kind: "hymn",
      source: 1,
      artwork: 1,
    },
    {
      id: "b",
      title: "B",
      subtitle: "",
      kind: "hymn",
      source: 2,
      artwork: 1,
    },
    {
      id: "c",
      title: "C",
      subtitle: "",
      kind: "hymn",
      source: 3,
      artwork: 1,
    },
  ];
  expect(
    resolveResumeHymnQueue({ id: "c", queueIds: ["b", "gone", "c"] }, catalog),
  ).toEqual({
    queue: [catalog[1], catalog[2]],
    index: 1,
  });
  expect(resolveResumeHymnQueue({ id: "b" }, catalog)).toEqual({
    queue: catalog,
    index: 1,
  });
  expect(resolveResumeHymnQueue({ id: "missing" }, catalog)).toBeNull();
});

it("sanitizes, persists, and compares HymnPlaybackSource while staying backward-compatible", async () => {
  expect(
    sanitizeHymnPlaybackSource({ kind: "cloud", id: " morning ", title: " 清晨歌单 " }),
  ).toEqual({ kind: "cloud", id: "morning", title: "清晨歌单" });
  expect(
    sanitizeHymnPlaybackSource({ kind: "personal", id: "p-1" }),
  ).toEqual({ kind: "personal", id: "p-1" });
  expect(sanitizeHymnPlaybackSource({ kind: "cloud", id: "   " })).toBeUndefined();
  expect(sanitizeHymnPlaybackSource({ kind: "favorites" })).toEqual({
    kind: "favorites",
  });
  expect(sanitizeHymnPlaybackSource({ kind: "downloads" })).toEqual({
    kind: "downloads",
  });
  expect(sanitizeHymnPlaybackSource({ kind: "unknown" })).toBeUndefined();
  expect(sanitizeHymnPlaybackSource("bad")).toBeUndefined();

  expect(
    isSameHymnPlaybackSource(
      { kind: "cloud", id: "morning", title: "旧标题" },
      { kind: "cloud", id: "morning", title: "新标题" },
    ),
  ).toBe(true);
  expect(
    isSameHymnPlaybackSource(
      { kind: "cloud", id: "morning" },
      { kind: "personal", id: "morning" },
    ),
  ).toBe(false);
  expect(
    isSameHymnPlaybackSource({ kind: "catalog" }, { kind: "catalog" }),
  ).toBe(true);
  expect(isSameHymnPlaybackSource(null, { kind: "catalog" })).toBe(false);

  // Corrupted source is dropped without losing playback record
  expect(
    restoreLastHymnPlayback({
      id: "a",
      title: "A",
      position: 40,
      updatedAt: 100,
      source: { kind: "cloud", id: "" },
    }),
  ).toEqual({
    id: "a",
    title: "A",
    position: 40,
    updatedAt: 100,
  });

  // Persists and rehydrates valid source
  useAppStore.getState().saveLastHymnPlayback({
    id: song.id,
    title: song.title,
    position: 55,
    duration: 200,
    source: { kind: "cloud", id: "morning", title: "清晨歌单" },
    updatedAt: 900,
  });
  const { flushAppStorage } = await import("../src/state/app-store");
  await flushAppStorage();
  const serialized = storage.saved.get("selah-library-v1")!;
  useAppStore.setState(useAppStore.getInitialState(), true);
  storage.saved.set("selah-library-v1", serialized);
  await useAppStore.persist.rehydrate();
  expect(useAppStore.getState().lastHymnPlayback?.source).toEqual({
    kind: "cloud",
    id: "morning",
    title: "清晨歌单",
  });
});
