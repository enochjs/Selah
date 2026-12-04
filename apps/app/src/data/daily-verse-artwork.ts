import dailyVersePool from "@selah/content/daily-verse-pool.json";
import {
  type DailyVerseCatalog,
  type DailyVerseReference,
} from "@selah/content/daily-verses";
import { dailyArtworkIndex } from "../domain/daily-verse-sharing";
import { dailyVerseArtworkAssets } from "./daily-verse-artwork-assets";

type Artwork = (typeof dailyVerseArtworkAssets)[number];

function referenceKey({
  bookId,
  chapter,
  verse,
  endVerse = verse,
}: DailyVerseReference) {
  return `${bookId}:${chapter}:${verse}:${endVerse}`;
}

const themeByReference = new Map(
  dailyVersePool.map(({ reference, artworkTheme }) => [
    referenceKey(reference),
    artworkTheme,
  ]),
);
const artworkById = new Map<string, Artwork>();
const artworkByTheme = new Map<string, Artwork[]>();
const legacyArtwork = new Map<number, Artwork>();
const newArtwork: Artwork[] = [];

for (const artwork of dailyVerseArtworkAssets) {
  artworkById.set(artwork.id, artwork);
  for (const theme of artwork.themes) {
    const matching = artworkByTheme.get(theme) ?? [];
    matching.push(artwork);
    artworkByTheme.set(theme, matching);
  }
  if (artwork.legacyIndex === undefined) newArtwork.push(artwork);
  else legacyArtwork.set(artwork.legacyIndex, artwork);
}

// Keep each surviving image at its original date offset. Fill removed slots with new images.
const legacyArtworkCount = 38;
const legacyRotation = Array.from(
  { length: legacyArtworkCount },
  (_, index) => legacyArtwork.get(index) ?? newArtwork.shift(),
);
const fallbackRotation = [...legacyRotation, ...newArtwork];
const previousSixDays = 6 * 86_400_000;
const selectionsByCatalog = new WeakMap<
  DailyVerseCatalog,
  Map<string, Artwork>
>();

function firstUnused(
  candidates: readonly (Artwork | undefined)[],
  start: number,
  recent?: ReadonlySet<string>,
): Artwork | undefined {
  for (let offset = 0; offset < candidates.length; offset++) {
    const artwork = candidates[(start + offset) % candidates.length];
    if (artwork && !recent?.has(artwork.id)) return artwork;
  }
  return undefined;
}

function fallbackArtwork(date: string, recent?: ReadonlySet<string>): Artwork {
  const index = dailyArtworkIndex(date, legacyArtworkCount);
  return (
    firstUnused(fallbackRotation, index, recent) ?? dailyVerseArtworkAssets[0]
  );
}

function selectSchedule(catalog: DailyVerseCatalog) {
  const selections = new Map<string, Artwork>();
  const entries = catalog.items
    .filter((item) => item.status === "approved")
    .sort((a, b) => a.date.localeCompare(b.date));
  let recent: { timestamp: number; id: string }[] = [];
  for (const { date, reference } of entries) {
    const timestamp = Date.parse(`${date}T00:00:00Z`);
    recent = recent.filter(
      (item) => timestamp - item.timestamp <= previousSixDays,
    );
    const used = new Set(recent.map((item) => item.id));
    const theme = themeByReference.get(referenceKey(reference));
    const matching = theme ? artworkByTheme.get(theme) : undefined;
    const themed =
      matching &&
      firstUnused(matching, dailyArtworkIndex(date, matching.length), used);
    const artwork = themed ?? fallbackArtwork(date, used);
    selections.set(date, artwork);
    recent.push({ timestamp, id: artwork.id });
  }
  return selections;
}

export function dailyVerseArtworkSelection(
  date: string,
  catalog?: DailyVerseCatalog,
) {
  if (catalog) {
    let selections = selectionsByCatalog.get(catalog);
    if (!selections) {
      selections = selectSchedule(catalog);
      selectionsByCatalog.set(catalog, selections);
    }
    const selected = selections.get(date);
    if (selected) return selected;
  }
  return fallbackArtwork(date);
}

function artworkForShare(date: string, artworkId?: string) {
  return (
    (artworkId && artworkById.get(artworkId)) ||
    dailyVerseArtworkSelection(date)
  );
}

export function dailyVerseArtwork(date: string, artworkId?: string) {
  return artworkForShare(date, artworkId).image;
}

export function dailyVerseHomeArtwork(date: string, artworkId?: string) {
  return dailyVerseArtwork(date, artworkId);
}

export function dailyVerseBackdrop(date: string, artworkId?: string) {
  return artworkForShare(date, artworkId).backdrop;
}
