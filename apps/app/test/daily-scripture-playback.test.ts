import { beforeEach, expect, it, vi } from "vitest";
import type { AudioTrack, ChapterRecording } from "../src/domain/models";

const context = vi.hoisted(() => ({
  tracks: [] as AudioTrack[],
  recording: null as ChapterRecording | null,
  server: null as string | null,
}));

vi.mock("../src/config/resources", () => ({
  resourceServerUrl: () => context.server,
}));
vi.mock("../src/data/audio-repository", () => ({
  getChapterRecording: () => context.recording,
}));
vi.mock("../src/features/audio/catalog", () => ({
  chapterTracks: () => context.tracks,
}));

import { resolveScripturePlayback } from "../src/features/audio/scripture-playback";

const reference = { bookId: "john", chapter: 5, verse: 3, endVerse: 4 };
const source = { uri: "https://example.test/john-5.mp3" };
const track: AudioTrack = {
  id: "john-5-3-en",
  title: "John 5:3",
  subtitle: "",
  kind: "scripture",
  bookId: "john",
  chapter: 5,
  verse: 3,
  locale: "en",
  source,
  artwork: 1,
  startTime: 4,
  endTime: 10,
};
const recording: ChapterRecording = {
  path: "/john-5.mp3",
  duration: 60,
  alignmentStatus: "partial",
  segments: [],
};

beforeEach(() => {
  context.server = "https://example.test";
});

it("rejects an excerpt with a verse that the source did not narrate", () => {
  context.tracks = [track];
  context.recording = {
    ...recording,
    missingVerses: [{ verse: 4, reason: "not-narrated-in-source" }],
  };
  expect(resolveScripturePlayback(reference, "en", "passage")).toEqual({
    unavailable: "missing",
  });
});

it("uses only original chapter ranges for the requested verses", () => {
  context.recording = recording;
  context.tracks = [
    { ...track, verse: 2, startTime: 0, endTime: 4 },
    {
      ...track,
      source: { uri: "https://example.test/verse-3.mp3" },
      startTime: undefined,
      endTime: undefined,
      chapterAudio: { source, startTime: 4, endTime: 10 },
    },
    { ...track, id: "john-5-4-en", verse: 4, startTime: 11, endTime: 16 },
    { ...track, verse: 5, startTime: 17, endTime: 19 },
  ];
  const result = resolveScripturePlayback(reference, "en", "passage");
  expect(result).toMatchObject({
    index: 0,
    tracks: [
      { source, verse: 3, startTime: 4, endTime: 10 },
      { source, verse: 4, startTime: 11, endTime: 16 },
    ],
  });
});

it("rejects unverified and merged boundaries that include outside verses", () => {
  context.recording = recording;
  context.tracks = [
    track,
    { ...track, verse: 4, coveredVerses: [4, 5], startTime: 11, endTime: 16 },
  ];
  expect(resolveScripturePlayback(reference, "en", "passage")).toEqual({
    unavailable: "unaligned",
  });
  context.recording = { ...recording, alignmentStatus: "review-required" };
  context.tracks = [track];
  expect(
    resolveScripturePlayback({ ...reference, endVerse: 3 }, "en", "passage"),
  ).toEqual({ unavailable: "unaligned" });
});

it("disables daily playback without a configured server even when a chapter is downloaded", () => {
  context.recording = recording;
  context.tracks = [{ ...track, source: { uri: "file:///john-5.mp3" } }];
  context.server = null;
  const singleVerse = { ...reference, endVerse: 3 };
  expect(resolveScripturePlayback(singleVerse, "en", "passage")).toEqual({
    unavailable: "server",
  });
  expect(resolveScripturePlayback(singleVerse, "en", "chapter")).toEqual({
    tracks: context.tracks,
    index: 0,
  });
});
