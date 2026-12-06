import type { AudioTrack, RepeatMode } from "./models";

export type MusicPlaylistSelection =
  { kind: "favorites" } | { kind: "personal" | "cloud"; id: string };

export function restorePlaylistSelection(
  value: unknown,
): MusicPlaylistSelection | null {
  if (!value || typeof value !== "object" || !("kind" in value)) return null;
  if (value.kind === "favorites") return { kind: "favorites" };
  if (
    (value.kind === "personal" || value.kind === "cloud") &&
    "id" in value &&
    typeof value.id === "string" &&
    value.id.trim()
  )
    return { kind: value.kind, id: value.id };
  return null;
}

/** Saved references retain names when a platform recording is no longer published. */
export interface HymnReference {
  id: string;
  title: string;
}

export interface RecentHymn extends HymnReference {
  playedAt: number;
}

export type HymnPlaybackSource =
  | { kind: "favorites" | "recent" | "catalog" | "downloads" }
  | { kind: "personal" | "cloud"; id: string; title?: string };

const SIMPLE_PLAYBACK_SOURCE_KINDS = new Set([
  "favorites",
  "recent",
  "catalog",
  "downloads",
]);

export function sanitizeHymnPlaybackSource(
  value: unknown,
): HymnPlaybackSource | undefined {
  if (!value || typeof value !== "object" || !("kind" in value))
    return undefined;
  const row = value as Record<string, unknown>;
  if (
    typeof row.kind === "string" &&
    SIMPLE_PLAYBACK_SOURCE_KINDS.has(row.kind)
  ) {
    return {
      kind: row.kind as "favorites" | "recent" | "catalog" | "downloads",
    };
  }
  if (row.kind === "personal" || row.kind === "cloud") {
    const id = typeof row.id === "string" ? row.id.trim() : "";
    if (!id) return undefined;
    const rawTitle =
      typeof row.title === "string" ? row.title.trim().slice(0, 80) : "";
    return rawTitle
      ? { kind: row.kind, id, title: rawTitle }
      : { kind: row.kind, id };
  }
  return undefined;
}

export function isSameHymnPlaybackSource(
  a?: HymnPlaybackSource | null,
  b?: HymnPlaybackSource | null,
): boolean {
  if (!a || !b || a.kind !== b.kind) return false;
  if (a.kind === "personal" || a.kind === "cloud") {
    return b.kind === a.kind && a.id === b.id;
  }
  return true;
}

export interface LastHymnPlayback extends HymnReference {
  position: number;
  duration?: number;
  queueIds?: string[];
  repeat?: RepeatMode;
  rate?: number;
  volume?: number;
  source?: HymnPlaybackSource;
  updatedAt: number;
}

const MAX_SAVED_HYMN_QUEUE = 2000;
const HYMN_RESUME_END_MARGIN = 1.5;
const HYMN_REPEAT_MODES: readonly RepeatMode[] = [
  "off",
  "verse",
  "chapter",
  "shuffle",
];

function roundTenths(value: number): number {
  return Math.round(value * 10) / 10;
}

function roundHundredths(value: number): number {
  return Math.round(value * 100) / 100;
}

export function sanitizeLastHymnPlayback(
  value: LastHymnPlayback,
): LastHymnPlayback | null {
  const id = typeof value.id === "string" ? value.id.trim() : "";
  const title = typeof value.title === "string" ? value.title.trim() : "";
  if (
    !id ||
    !title ||
    typeof value.position !== "number" ||
    !Number.isFinite(value.position) ||
    value.position < 0 ||
    typeof value.updatedAt !== "number" ||
    !Number.isFinite(value.updatedAt) ||
    value.updatedAt <= 0
  )
    return null;
  const duration =
    typeof value.duration === "number" &&
    Number.isFinite(value.duration) &&
    value.duration > 0
      ? roundTenths(value.duration)
      : undefined;
  const rawPosition = roundTenths(value.position);
  const position =
    duration !== undefined ? Math.min(rawPosition, duration) : rawPosition;
  let queueIds: string[] | undefined;
  if (Array.isArray(value.queueIds)) {
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const item of value.queueIds) {
      if (unique.length >= MAX_SAVED_HYMN_QUEUE) break;
      if (typeof item !== "string") continue;
      const trimmed = item.trim();
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      unique.push(trimmed);
    }
    if (unique.length > 0 && seen.has(id)) queueIds = unique;
  }
  const repeat =
    typeof value.repeat === "string" &&
    HYMN_REPEAT_MODES.includes(value.repeat as RepeatMode)
      ? (value.repeat as RepeatMode)
      : undefined;
  const rate =
    typeof value.rate === "number" &&
    Number.isFinite(value.rate) &&
    value.rate >= 0.25 &&
    value.rate <= 4
      ? roundHundredths(value.rate)
      : undefined;
  const volume =
    typeof value.volume === "number" &&
    Number.isFinite(value.volume) &&
    value.volume >= 0 &&
    value.volume <= 1
      ? roundHundredths(value.volume)
      : undefined;
  const source = sanitizeHymnPlaybackSource(value.source);
  return {
    id,
    title,
    position,
    ...(duration !== undefined ? { duration } : {}),
    ...(queueIds ? { queueIds } : {}),
    ...(repeat !== undefined ? { repeat } : {}),
    ...(rate !== undefined ? { rate } : {}),
    ...(volume !== undefined ? { volume } : {}),
    ...(source !== undefined ? { source } : {}),
    updatedAt: value.updatedAt,
  };
}

export function restoreLastHymnPlayback(
  value: unknown,
): LastHymnPlayback | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  return sanitizeLastHymnPlayback({
    id: row.id as string,
    title: row.title as string,
    position: row.position as number,
    duration: row.duration as number | undefined,
    queueIds: row.queueIds as string[] | undefined,
    repeat: row.repeat as RepeatMode | undefined,
    rate: row.rate as number | undefined,
    volume: row.volume as number | undefined,
    source: row.source as HymnPlaybackSource | undefined,
    updatedAt: row.updatedAt as number,
  });
}

export function resumeHymnPosition(
  position: number,
  duration?: number,
): number {
  if (!Number.isFinite(position) || position <= 0) return 0;
  if (duration !== undefined && Number.isFinite(duration) && duration > 0) {
    if (duration > 5 && position >= duration - HYMN_RESUME_END_MARGIN)
      return 0;
    return Math.min(position, duration);
  }
  return position;
}

export function resolveResumeHymnQueue(
  last: Pick<LastHymnPlayback, "id" | "queueIds">,
  catalog: AudioTrack[],
): { queue: AudioTrack[]; index: number } | null {
  const byId = new Map(catalog.map((track) => [track.id, track]));
  if (!byId.has(last.id)) return null;
  if (last.queueIds?.length) {
    const queue = last.queueIds.flatMap((id) => byId.get(id) ?? []);
    const index = queue.findIndex((track) => track.id === last.id);
    if (index >= 0) return { queue, index };
  }
  const index = catalog.findIndex((track) => track.id === last.id);
  return index >= 0 ? { queue: catalog, index } : null;
}

export function restoreRecentHymns(value: unknown): RecentHymn[] {
  if (!Array.isArray(value)) return [];
  const history: RecentHymn[] = [];
  for (const row of value as unknown[]) {
    if (history.length >= 60) break;
    if (
      row &&
      typeof row === "object" &&
      "id" in row &&
      typeof row.id === "string" &&
      row.id.trim() &&
      "title" in row &&
      typeof row.title === "string" &&
      row.title.trim() &&
      "playedAt" in row &&
      typeof row.playedAt === "number" &&
      Number.isFinite(row.playedAt) &&
      row.playedAt > 0 &&
      !history.some((item) => item.id === row.id)
    )
      history.push({ id: row.id, title: row.title, playedAt: row.playedAt });
  }
  return history;
}

export interface MusicPlaylist {
  id: string;
  name: string;
  hymns: HymnReference[];
}

export interface CloudPlaylist {
  id: string;
  titleZh: string;
  titleEn: string;
  descriptionZh: string;
  descriptionEn: string;
  cover: "morning" | "mountains" | "lake";
  hymnIds: string[];
  enabled: boolean;
}

export function playlistName(value: string): string | null {
  const name = value.trim();
  return name.length > 0 && name.length <= 60 ? name : null;
}

export function addHymnReference(
  hymns: HymnReference[],
  hymn: HymnReference,
): HymnReference[] {
  if (hymns.some((item) => item.id === hymn.id)) return hymns;
  return [...hymns, { id: hymn.id, title: hymn.title }];
}

export function moveHymnReference(
  hymns: HymnReference[],
  id: string,
  direction: -1 | 1,
): HymnReference[] {
  const index = hymns.findIndex((item) => item.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= hymns.length) return hymns;
  const next = [...hymns];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function references(value: unknown): HymnReference[] {
  if (!Array.isArray(value)) return [];
  return value.reduce<HymnReference[]>((items, row: unknown) => {
    if (
      row &&
      typeof row === "object" &&
      "id" in row &&
      typeof row.id === "string" &&
      row.id.trim() &&
      "title" in row &&
      typeof row.title === "string" &&
      row.title.trim()
    )
      return addHymnReference(items, { id: row.id, title: row.title });
    return items;
  }, []);
}

export function restoreMusicLibrary(favorites: unknown, playlists: unknown) {
  const musicPlaylists: MusicPlaylist[] = [];
  if (Array.isArray(playlists)) {
    for (const row of playlists as unknown[]) {
      if (
        !row ||
        typeof row !== "object" ||
        !("id" in row) ||
        typeof row.id !== "string" ||
        !row.id.trim() ||
        !("name" in row) ||
        typeof row.name !== "string" ||
        !playlistName(row.name) ||
        musicPlaylists.some((p) => p.id === row.id)
      )
        continue;
      musicPlaylists.push({
        id: row.id,
        name: playlistName(row.name)!,
        hymns: references("hymns" in row ? row.hymns : []),
      });
    }
  }
  return { favoriteHymns: references(favorites), musicPlaylists };
}
