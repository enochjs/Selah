import { expect, it } from "vitest";
import bundled from "@selah/content/daily-verses.json";
import { addDays, parseDailyVerseCatalog } from "@selah/content/daily-verses";
import {
  dailyVerseArtwork,
  dailyVerseArtworkSelection,
  dailyVerseBackdrop,
  dailyVerseHomeArtwork,
} from "../src/data/daily-verse-artwork";

const catalog = parseDailyVerseCatalog(bundled);

it("uses the published scripture reference to choose new-life artwork for Ezekiel 36:26", () => {
  const date = "2026-12-04";
  const entry = catalog.items.find((item) => item.date === date)!;
  const published = {
    ...catalog,
    items: [{ ...entry, theme: "unrelated legacy label" }],
  };
  const artwork = dailyVerseArtworkSelection(date, published);
  expect(artwork.themes).toContain("新生");
  expect(dailyVerseArtworkSelection(date, catalog).themes).toContain("新生");
  expect(dailyVerseHomeArtwork(date, artwork.id)).toBe(artwork.image);
  expect(dailyVerseArtwork(date, artwork.id)).toBe(artwork.image);
  expect(dailyVerseBackdrop(date, artwork.id)).toBe(artwork.backdrop);
});

it("deterministically rotates within a theme when matches are available", () => {
  const start = "2026-12-04";
  const entry = catalog.items.find((item) => item.date === start)!;
  const dates = Array.from({ length: 3 }, (_, index) => addDays(start, index));
  const items = dates.map((date) => ({ ...entry, date, id: date }));
  const published = { ...catalog, items };
  const original = dates.map((date) =>
    dailyVerseArtworkSelection(date, published),
  );
  expect(new Set(original.map((artwork) => artwork.id)).size).toBe(
    dates.length,
  );
  expect(original.every((artwork) => artwork.themes.includes("新生"))).toBe(
    true,
  );
  const reversed = { ...catalog, items: [...items].reverse() };
  expect(
    dates.map((date) => dailyVerseArtworkSelection(date, reversed)),
  ).toEqual(original);
});

it("never repeats artwork within any seven-day window in the published schedule", () => {
  const selected = catalog.items.map(
    (item) => dailyVerseArtworkSelection(item.date, catalog).id,
  );
  for (let index = 0; index < selected.length - 6; index++) {
    expect(new Set(selected.slice(index, index + 7)).size).toBe(7);
  }
});

it("preserves date rotation for an unannotated verse and old share payloads", () => {
  const date = "2026-12-05";
  const entry = catalog.items.find((item) => item.date === date)!;
  const published = {
    ...catalog,
    items: [
      { ...entry, reference: { bookId: "genesis", chapter: 1, verse: 2 } },
    ],
  };
  const artwork = dailyVerseArtworkSelection(date, published);
  expect(artwork.id).toBe("10685969");
  expect(dailyVerseArtwork(date)).toBe(artwork.image);
  expect(dailyVerseBackdrop(date)).toBe(artwork.backdrop);
});
