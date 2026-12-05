import { createRequire } from "node:module";
import { expect, it, vi } from "vitest";
import morningStarCover from "../assets/daily-artwork/wm1800340.jpg";
import coverAssignments from "../src/data/hymn-cover-assignments.json";
import { hymns } from "../src/features/audio/catalog";

vi.mock("../src/data/bible-repository", () => ({ bibleRepository: {} }));
vi.mock("../src/data/audio-repository", () => ({ getChapterRecording: vi.fn() }));
vi.mock("../src/config/resources", () => ({
  resourceUrl: (path: string) => `https://selah.example${path}`,
}));
vi.mock("../src/shared/theme", () => ({ images: { morning: 1 } }));

const recording = {
  id: "hymn-462f159d-1257-4062-aba5-52f84a03b494",
  titleZh: "主如明亮晨星",
  titleEn: "Bright Morning Star",
  subtitleZh: "普通话合唱版",
  subtitleEn: "Mandarin choir",
  enabled: true,
  duration: 264,
  audioPath: `/api/audio/hymns/${"a".repeat(64)}.mp3`,
};

function tracksFor(items: Parameters<typeof hymns>[1]) {
  // Node needs an asset loader for the bundled audio sources that Metro handles.
  const { extensions } = createRequire(import.meta.url);
  const previous = extensions[".mp3"];
  extensions[".mp3"] = (module) => {
    module.exports = 2;
  };
  try {
    return hymns("zh", items);
  } finally {
    if (previous) extensions[".mp3"] = previous;
    else delete extensions[".mp3"];
  }
}

it("selects the curated cover by recording ID even when another hymn has the same title", () => {
  const tracks = tracksFor([
    recording,
    { ...recording, id: "another-recording" },
  ]);

  expect(tracks.map((track) => track.artwork)).toEqual([morningStarCover, 1]);
});

it("gives the two published recordings of 安静 separate, deliberately selected covers", () => {
  const tracks = tracksFor([
    {
      ...recording,
      titleZh: "安静",
      id: "hymn-89db1e5d-97a6-45fa-a968-535dd045803b",
    },
    {
      ...recording,
      titleZh: "安静",
      id: "hymn-bbab912b-dec2-4127-aa48-dd555d7a544b",
    },
  ]);

  const artwork = tracks.map((track) => track.artwork);
  expect(new Set(artwork).size).toBe(2);
  expect(artwork).not.toContain(1);
});

it("resolves every curated cover to a bundled image through the playback catalog", () => {
  const ids = Object.keys(coverAssignments);
  const tracks = tracksFor(ids.map((id) => ({ ...recording, id })));

  expect(tracks.map((track) => track.id)).toEqual(ids);
  expect(tracks.filter((track) => !track.artwork || track.artwork === 1)).toEqual([]);
});
