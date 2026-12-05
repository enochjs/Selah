import dailyVersePool from "@selah/content/daily-verse-pool.json";
import {
  type DailyVerseCatalog,
  type DailyVerseReference,
} from "@selah/content/daily-verses";
import { dailyArtworkIndex } from "../domain/daily-verse-sharing";
import {
  dailyVerseArtworkAssets,
  type DailyVerseArtworkAsset,
} from "./daily-verse-artwork-assets";

export type DailyVerseArtwork = DailyVerseArtworkAsset;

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
const artworkById = new Map<string, DailyVerseArtwork>();
const artworkByTheme = new Map<string, DailyVerseArtwork[]>();

for (const artwork of dailyVerseArtworkAssets) {
  artworkById.set(artwork.id, artwork);
  for (const theme of artwork.themes) {
    const matching = artworkByTheme.get(theme) ?? [];
    matching.push(artwork);
    artworkByTheme.set(theme, matching);
  }
}

const previousSixDays = 6 * 86_400_000;
const selectionsByCatalog = new WeakMap<
  DailyVerseCatalog,
  Map<string, DailyVerseArtwork>
>();

function firstUnused(
  candidates: readonly DailyVerseArtwork[],
  start: number,
  recent?: ReadonlySet<string>,
): DailyVerseArtwork | undefined {
  if (!candidates.length) return undefined;
  for (let offset = 0; offset < candidates.length; offset++) {
    const artwork = candidates[(start + offset) % candidates.length];
    if (artwork && !recent?.has(artwork.id)) return artwork;
  }
  return undefined;
}

function fallbackArtwork(
  date: string,
  recent?: ReadonlySet<string>,
): DailyVerseArtwork {
  const index = dailyArtworkIndex(date, dailyVerseArtworkAssets.length);
  return (
    firstUnused(dailyVerseArtworkAssets, index, recent) ??
    dailyVerseArtworkAssets[0]
  );
}

function selectSchedule(catalog: DailyVerseCatalog) {
  const selections = new Map<string, DailyVerseArtwork>();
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
    const candidates = (theme && artworkByTheme.get(theme)) || undefined;
    const themed =
      candidates &&
      firstUnused(candidates, dailyArtworkIndex(date, candidates.length), used);
    const artwork = themed ?? fallbackArtwork(date, used);
    selections.set(date, artwork);
    recent.push({ timestamp, id: artwork.id });
  }
  return selections;
}

export function dailyVerseArtworkSelection(
  date: string,
  catalog?: DailyVerseCatalog,
): DailyVerseArtwork {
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

export function dailyVerseArtworkForShare(
  date: string,
  artworkId?: string,
): DailyVerseArtwork {
  return (
    (artworkId && artworkById.get(artworkId)) ||
    dailyVerseArtworkSelection(date)
  );
}

export function dailyVerseArtwork(date: string, artworkId?: string) {
  return dailyVerseArtworkForShare(date, artworkId).image;
}

export function dailyVerseBackdrop(date: string, artworkId?: string) {
  return dailyVerseArtworkForShare(date, artworkId).backdrop;
}
