import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import bundled from "@selah/content/daily-verses.json";
import {
  addDays,
  dailyVerseArtworkThemes,
  parseDailyVerseCatalog,
} from "@selah/content/daily-verses";
import {
  dailyVerseArtwork,
  dailyVerseArtworkForShare,
  dailyVerseArtworkSelection,
  dailyVerseBackdrop,
} from "../src/data/daily-verse-artwork";
import { dailyVerseArtworkAssets } from "../src/data/daily-verse-artwork-assets";

const catalog = parseDailyVerseCatalog(bundled);
const artworkDir = resolve(__dirname, "../assets/daily-artwork");
const selectionManifestPath = resolve(
  __dirname,
  "../../../.ai-runs/20261204-daily-verse-visual-reset/artwork-selection.json",
);

interface SourceEntry {
  file: string;
  backdropFile: string;
  title: string;
  themes: string[];
  focusY: number;
  width: number;
  height: number;
  provider: string;
  source: string;
  license: string;
  originalUrl: string;
  originalSha256: string;
  sha256: string;
  backdropSha256: string;
  processing?: string;
  author?: string;
}

function sha256Of(filename: string) {
  return createHash("sha256")
    .update(readFileSync(resolve(artworkDir, filename)))
    .digest("hex");
}

it("keeps sources.json, asset module, and disk files in exact 1-to-1 sync with valid sha256 and focusY", () => {
  const sources = JSON.parse(
    readFileSync(resolve(artworkDir, "sources.json"), "utf8"),
  ) as SourceEntry[];
  const diskImages = readdirSync(artworkDir)
    .filter((name) => name.endsWith(".jpg"))
    .sort();
  const expectedFiles = sources
    .flatMap((entry) => [entry.file, entry.backdropFile])
    .sort();

  expect(sources).toHaveLength(40);
  expect(diskImages).toEqual(expectedFiles);
  expect(dailyVerseArtworkAssets.map((item) => item.id)).toEqual(
    sources.map((entry) => entry.file.replace(/\.jpg$/, "")),
  );

  for (const [index, entry] of sources.entries()) {
    const asset = dailyVerseArtworkAssets[index];
    expect(entry.focusY).toBeGreaterThanOrEqual(0);
    expect(entry.focusY).toBeLessThanOrEqual(1);
    expect(asset.focusY).toBe(entry.focusY);
    expect(entry.width).toBeGreaterThan(0);
    expect(entry.height).toBeGreaterThan(0);
    expect(asset.width).toBe(entry.width);
    expect(asset.height).toBe(entry.height);
    expect(asset.title).toBe(entry.title);
    expect(asset.themes).toEqual(entry.themes);
    expect(sha256Of(entry.file)).toBe(entry.sha256);
    expect(sha256Of(entry.backdropFile)).toBe(entry.backdropSha256);
  }
});

it("excludes all rejected artwork IDs and forbidden subjects and matches the curated selection", () => {
  const rejectedIds = [
    "good-shepherd",
    "galilee-breakfast",
    "wm2053274",
    "wm2412959",
    "wm1806888",
    "ov61c7b255",
    "ovc4528067",
    "wm1885731",
    "ovfa762732",
    "10685969",
    "7501440",
    "27307156",
    "40752821",
    "11897299",
    "34566380",
    "32329364",
    "17437556",
    "31561191",
    "33338108",
    "33211927",
    "32468377",
    "37666344",
    "36718186",
    "15666607",
    "2102619",
    "14095265",
    "12011993",
    "28450914",
    "13166995",
    "30239094",
    "32408793",
    "37536652",
    "32203387",
    "29547881",
    "15597876",
    "4790471",
    "7445000",
    "12812921",
  ];
  const forbiddenPattern =
    /jesus|christ|cross|dove|rainbow|candle|coffee|bible|person|people|man|woman|portrait|face/i;
  const sources = JSON.parse(
    readFileSync(resolve(artworkDir, "sources.json"), "utf8"),
  ) as SourceEntry[];
  const activeIds = new Set(dailyVerseArtworkAssets.map((item) => item.id));
  const diskNames = new Set(readdirSync(artworkDir));

  for (const id of rejectedIds) {
    expect(activeIds.has(id)).toBe(false);
    expect(diskNames.has(`${id}.jpg`)).toBe(false);
    expect(diskNames.has(`${id}-backdrop.jpg`)).toBe(false);
  }
  for (const entry of sources) {
    expect(forbiddenPattern.test(entry.title)).toBe(false);
    expect(forbiddenPattern.test(entry.source)).toBe(false);
  }
  if (existsSync(selectionManifestPath)) {
    const manifest = JSON.parse(
      readFileSync(selectionManifestPath, "utf8"),
    ) as { id: string }[];
    expect(sources.map((entry) => entry.file.replace(/\.jpg$/, "")).sort()).toEqual(
      manifest.map((entry) => entry.id).sort(),
    );
  }
});

it("meets theme coverage minimums for every artwork theme", () => {
  const counts = new Map<string, number>();
  for (const asset of dailyVerseArtworkAssets) {
    for (const theme of asset.themes) {
      counts.set(theme, (counts.get(theme) ?? 0) + 1);
    }
  }
  for (const theme of dailyVerseArtworkThemes) {
    const minimum = theme === "恩典" || theme === "同在" ? 6 : 4;
    expect(counts.get(theme) ?? 0).toBeGreaterThanOrEqual(minimum);
  }
});

it("selects new-life artwork for Ezekiel 36:26, never repeats within 7 days, and is order-independent", () => {
  const date = "2026-12-04";
  const entry = catalog.items.find((item) => item.date === date)!;
  const published = {
    ...catalog,
    items: [{ ...entry, theme: "unrelated legacy label" }],
  };
  const artwork = dailyVerseArtworkSelection(date, published);
  expect(artwork.themes).toContain("新生");
  expect(dailyVerseArtworkSelection(date, catalog).themes).toContain("新生");
  expect(dailyVerseArtwork(date, artwork.id)).toBe(artwork.image);
  expect(dailyVerseBackdrop(date, artwork.id)).toBe(artwork.backdrop);

  const approved = catalog.items
    .filter((item) => item.status === "approved")
    .sort((a, b) => a.date.localeCompare(b.date));
  const selected = approved.map(
    (item) => dailyVerseArtworkSelection(item.date, catalog).id,
  );
  for (let index = 0; index < selected.length - 6; index++) {
    expect(new Set(selected.slice(index, index + 7)).size).toBe(7);
  }

  const shuffled = {
    ...catalog,
    items: [...catalog.items].reverse(),
  };
  expect(
    approved.map((item) => dailyVerseArtworkSelection(item.date, shuffled).id),
  ).toEqual(selected);

  const dates = Array.from({ length: 4 }, (_, index) => addDays(date, index));
  const sameTheme = {
    ...catalog,
    items: dates.map((d) => ({ ...entry, date: d, id: d })),
  };
  const rotated = dates.map((d) => dailyVerseArtworkSelection(d, sameTheme));
  expect(new Set(rotated.map((item) => item.id)).size).toBe(4);
  expect(rotated.every((item) => item.themes.includes("新生"))).toBe(true);
});

it("falls back cleanly when a share payload references a deleted artwork id", () => {
  const date = "2026-12-04";
  const expected = dailyVerseArtworkSelection(date);
  expect(dailyVerseArtworkForShare(date, "7501440")).toBe(expected);
  expect(dailyVerseArtwork(date, "wm2412959")).toBe(expected.image);
  expect(dailyVerseBackdrop(date, "good-shepherd")).toBe(expected.backdrop);
});
