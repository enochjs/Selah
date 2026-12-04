import { resourceServerUrl } from "../../config/resources";
import { getChapterRecording } from "../../data/audio-repository";
import type { AudioTrack, ChapterRecording, Locale } from "../../domain/models";
import { chapterTracks } from "./catalog";

export interface ScriptureReference {
  bookId: string;
  chapter: number;
  verse: number;
  endVerse?: number;
}

type Unavailable = "missing" | "server" | "chapter" | "unaligned";
type ScripturePlayback =
  { tracks: AudioTrack[]; index: number } | { unavailable: Unavailable };

const unavailableLabels: Record<Unavailable, [string, string]> = {
  missing: [
    "原录音未朗读本节",
    "This verse is not narrated in the source recording.",
  ],
  server: ["请配置资源服务地址", "Configure the resource server URL."],
  chapter: [
    "无法读取本章音频，请检查资源服务地址与连接。",
    "Chapter audio is unavailable. Check the resource server connection.",
  ],
  unaligned: [
    "本节在此译本中未收录，或暂无可定位的录音。",
    "This verse is omitted in this version or has no aligned audio.",
  ],
};

export function scripturePlaybackMessage(
  unavailable: Unavailable,
  bi: (zh: string, en: string) => string,
): string {
  return bi(...unavailableLabels[unavailable]);
}

export function matchesScripturePassage(
  track: AudioTrack | null,
  reference: ScriptureReference,
  locale: Locale,
): boolean {
  return (
    track?.kind === "scripture" &&
    track.bookId === reference.bookId &&
    track.chapter === reference.chapter &&
    track.locale === locale &&
    track.scripturePassage?.verse === reference.verse &&
    track.scripturePassage.endVerse === (reference.endVerse ?? reference.verse)
  );
}

function coversVerse(track: AudioTrack, verse: number): boolean {
  return track.verse === verse || !!track.coveredVerses?.includes(verse);
}

function boundedTracks(
  tracks: AudioTrack[],
  recording: ChapterRecording,
  verse: number,
  endVerse: number,
): AudioTrack[] {
  const selected: AudioTrack[] = [];
  let previousTrack: AudioTrack | undefined;
  for (let number = verse; number <= endVerse; number++) {
    const track = tracks.find((item) => coversVerse(item, number));
    if (!track) return [];
    if (track === previousTrack) continue;
    const { source, startTime, endTime } = track.chapterAudio ?? track;
    const previous = selected.at(-1);
    if (
      track.verse === undefined ||
      track.verse < verse ||
      track.verse > endVerse ||
      track.coveredVerses?.some(
        (covered) => covered < verse || covered > endVerse,
      ) ||
      startTime === undefined ||
      endTime === undefined ||
      !Number.isFinite(startTime) ||
      !Number.isFinite(endTime) ||
      startTime < 0 ||
      startTime >= endTime ||
      endTime > recording.duration ||
      startTime < (previous?.startTime ?? 0) ||
      endTime <= (previous?.endTime ?? 0) ||
      (previous &&
        (typeof source !== "object" ||
          typeof previous.source !== "object" ||
          source.uri !== previous.source.uri))
    )
      return [];
    selected.push({
      ...track,
      id: `${track.id}-passage-${verse}-${endVerse}`,
      scripturePassage: { verse, endVerse },
      chapterAudio: undefined,
      source,
      startTime,
      endTime,
      duration: endTime - startTime,
    });
    previousTrack = track;
  }
  return selected;
}

export function resolveScripturePlayback(
  reference: ScriptureReference,
  locale: Locale,
  scope: "chapter" | "passage",
): ScripturePlayback {
  const { bookId, chapter, verse, endVerse = verse } = reference;
  if (
    !Number.isInteger(verse) ||
    !Number.isInteger(endVerse) ||
    verse < 1 ||
    endVerse < verse
  )
    return { unavailable: "unaligned" };
  const recording = getChapterRecording(bookId, chapter, locale);
  if (
    recording?.missingVerses?.some(
      (item) =>
        item.verse >= verse &&
        item.verse <= endVerse &&
        item.reason === "not-narrated-in-source",
    )
  )
    return { unavailable: "missing" };
  const server = resourceServerUrl();
  if (scope === "passage" && !server) return { unavailable: "server" };
  const tracks = chapterTracks(bookId, chapter, locale);
  if (!tracks.length)
    return { unavailable: server ? "chapter" : "server" };
  if (scope === "chapter") {
    const index = tracks.findIndex((track) => coversVerse(track, verse));
    if (index >= 0) return { tracks, index };
    if (tracks.length === 1 && tracks[0].verse === undefined)
      return { tracks, index: 0 };
  } else if (
    recording &&
    Number.isFinite(recording.duration) &&
    recording.alignmentStatus !== "pending" &&
    recording.alignmentStatus !== "review-required" &&
    recording.timingQuality !== "unaligned"
  ) {
    const selected = boundedTracks(tracks, recording, verse, endVerse);
    if (selected.length) return { tracks: selected, index: 0 };
  }
  return { unavailable: "unaligned" };
}
