import { normalizeWord } from "./vocabulary";
import { isLookupWord } from "./word-tokenization";
import type { Locale } from "./models";

export type PronunciationAccent = "us" | "uk" | "other";

export interface DictionaryPronunciation {
  accent: PronunciationAccent;
  phonetic?: string;
  audioUrl?: string;
}

export interface DictionaryEntry {
  word: string;
  lemma: string;
  meaning: string;
  phonetic: string;
  type: string;
  source: "Selah" | "ECDICT" | "dictionaryapi.dev" | "Wiktionary";
  language: "zh" | "en";
  audioUrl?: string;
  pronunciations?: DictionaryPronunciation[];
  attribution?: { name: string; url: string }[];
}

export function getEntryPronunciations(
  entry: DictionaryEntry | null | undefined,
): DictionaryPronunciation[] {
  if (!entry) return [];
  if (entry.pronunciations?.length) return entry.pronunciations;
  if (entry.phonetic || entry.audioUrl) {
    return [
      {
        accent: "other",
        phonetic: entry.phonetic || undefined,
        audioUrl: entry.audioUrl,
      },
    ];
  }
  return [];
}

export function mergeEntryPronunciations(
  base: DictionaryEntry,
  online: DictionaryEntry,
): DictionaryEntry {
  const onlineList = getEntryPronunciations(online);
  const onlineByAccent = new Map<PronunciationAccent, DictionaryPronunciation>();
  for (const item of onlineList) {
    if (!onlineByAccent.has(item.accent)) onlineByAccent.set(item.accent, item);
  }
  const baseList = getEntryPronunciations(base);
  const merged = new Map<PronunciationAccent, DictionaryPronunciation>();
  for (const item of baseList) {
    merged.set(item.accent, { ...item });
  }
  let addedAudio = false;
  for (const accent of ["us", "uk"] as const) {
    const remote = onlineByAccent.get(accent);
    if (!remote) continue;
    const local = merged.get(accent);
    if (remote.audioUrl) {
      addedAudio = true;
      merged.set(accent, {
        accent,
        // Prefer the IPA explicitly paired with the recording when available.
        phonetic: remote.phonetic || local?.phonetic,
        audioUrl: remote.audioUrl,
      });
    } else if (!local && remote.phonetic) {
      merged.set(accent, { accent, phonetic: remote.phonetic });
    }
  }
  const hasUsOrUk = merged.has("us") || merged.has("uk");
  if (!hasUsOrUk) {
    const remoteOther = onlineByAccent.get("other");
    if (remoteOther?.audioUrl) {
      addedAudio = true;
      const localOther = merged.get("other");
      merged.set("other", {
        accent: "other",
        phonetic: remoteOther.phonetic || localOther?.phonetic,
        audioUrl: remoteOther.audioUrl,
      });
    }
  } else {
    merged.delete("other");
  }

  const ordered: DictionaryPronunciation[] = [];
  for (const accent of ["us", "uk", "other"] as const) {
    const item = merged.get(accent);
    if (item && (item.phonetic || item.audioUrl)) ordered.push(item);
  }
  if (!ordered.length) return base;

  const attribution = addedAudio
    ? deduplicateAttribution([
        ...(base.attribution ?? []),
        ...(online.attribution ?? []),
      ])
    : base.attribution;

  const primary = ordered[0];
  return {
    ...base,
    phonetic: primary.phonetic ?? base.phonetic,
    audioUrl: primary.audioUrl,
    pronunciations: ordered,
    ...(attribution?.length ? { attribution } : {}),
  };
}

function deduplicateAttribution(items: { name: string; url: string }[]) {
  return [
    ...new Map([...items].reverse().map((item) => [item.url, item])).values(),
  ].reverse();
}

interface LookupPorts {
  offline: (word: string, language: string) => DictionaryEntry | null;
  online: (
    word: string,
    language: string,
    definitionLocale?: Locale,
  ) => Promise<DictionaryEntry | null>;
  storage: {
    getItem: (key: string) => Promise<string | null>;
    setItem: (key: string, value: string) => Promise<unknown>;
  };
}

interface CachedEntry {
  at: number;
  language?: string;
  definitionLocale?: Locale;
  entry: DictionaryEntry;
}

function matchesLookup(
  row: CachedEntry,
  word: string,
  language: string,
  definitionLocale?: Locale,
) {
  return (
    row.entry.word === word &&
    (row.language ?? "en") === language &&
    row.definitionLocale === definitionLocale
  );
}

/** A separate bounded cache never changes the learner's saved library. */
export class DictionaryLookup {
  private pending = new Map<string, Promise<DictionaryEntry | null>>();
  private cacheKey = "selah-dictionary-cache-v2";
  private cacheWrite: Promise<void> = Promise.resolve();
  constructor(private readonly ports: LookupPorts) {}

  lookup(
    input: string,
    language = "en",
    definitionLocale?: Locale,
  ): Promise<DictionaryEntry | null> {
    const word = normalizeWord(input).replace(/’/g, "'");
    if (!isLookupWord(word)) return Promise.resolve(null);
    const offline = this.ports.offline(word, language);
    if (offline && definitionLocale !== "en") return Promise.resolve(offline);
    const key = `${language}:${definitionLocale ?? ""}:${word}`;
    const existing = this.pending.get(key);
    if (existing) return existing;
    const request = this.lookupOnline(word, language, definitionLocale)
      .then(
        (entry) => entry ?? offline,
        (error: unknown) => {
          if (offline) return offline;
          throw error;
        },
      )
      .finally(() => this.pending.delete(key));
    this.pending.set(key, request);
    return request;
  }

  /** Quietly attaches accent-matched online recordings to an offline English entry. */
  async enrichPronunciations(
    base: DictionaryEntry,
    language = "en",
  ): Promise<DictionaryEntry> {
    if (language.split("-")[0].toLowerCase() !== "en") return base;
    const word = normalizeWord(base.word).replace(/’/g, "'");
    if (!isLookupWord(word)) return base;
    const key = `en:en:${word}`;
    let request = this.pending.get(key);
    if (!request) {
      request = this.lookupOnline(word, "en", "en").finally(() =>
        this.pending.delete(key),
      );
      this.pending.set(key, request);
    }
    try {
      const online = await request;
      return online ? mergeEntryPronunciations(base, online) : base;
    } catch {
      return base;
    }
  }

  private async lookupOnline(
    word: string,
    language: string,
    definitionLocale?: Locale,
  ): Promise<DictionaryEntry | null> {
    let cache: CachedEntry[] = [];
    try {
      const value: unknown = JSON.parse(
        (await this.ports.storage.getItem(this.cacheKey)) ?? "[]",
      );
      if (Array.isArray(value))
        cache = value
          .filter(isCachedEntry)
          .filter((row) => Date.now() - row.at < 30 * 86400000)
          .slice(-200);
    } catch {
      /* Corrupt or unavailable storage must not block lookup. */
    }
    const saved = cache.find((row) =>
      matchesLookup(row, word, language, definitionLocale),
    );
    if (saved) return saved.entry;
    const entry = await this.ports.online(word, language, definitionLocale);
    if (entry && (!definitionLocale || entry.language === definitionLocale)) {
      const write = this.cacheWrite.then(async () => {
        // Read again to preserve other words completed during the network request.
        try {
          const latest: unknown = JSON.parse(
            (await this.ports.storage.getItem(this.cacheKey)) ?? "[]",
          );
          if (Array.isArray(latest)) cache = latest.filter(isCachedEntry);
        } catch {
          /* Use the last readable cache. */
        }
        cache = cache.filter(
          (row) => !matchesLookup(row, word, language, definitionLocale),
        );
        cache.push({ at: Date.now(), language, definitionLocale, entry });
        try {
          await this.ports.storage.setItem(
            this.cacheKey,
            JSON.stringify(cache.slice(-200)),
          );
        } catch {
          /* Lookup still succeeds if the device storage is full. */
        }
      });
      this.cacheWrite = write.catch(() => {});
      await write;
    }
    return entry;
  }
}

function isCachedEntry(value: unknown): value is CachedEntry {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.at === "number" &&
    (row.language === undefined || typeof row.language === "string") &&
    (row.definitionLocale === undefined ||
      row.definitionLocale === "zh" ||
      row.definitionLocale === "en") &&
    isDictionaryEntry(row.entry)
  );
}

const TRUSTED_AUDIO_PREFIX =
  "https://api.dictionaryapi.dev/media/pronunciations/en/";

function isTrustedAudioUrl(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(TRUSTED_AUDIO_PREFIX);
}

function isPronunciation(value: unknown): value is DictionaryPronunciation {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    (row.accent === "us" || row.accent === "uk" || row.accent === "other") &&
    (row.phonetic === undefined || typeof row.phonetic === "string") &&
    (row.audioUrl === undefined || isTrustedAudioUrl(row.audioUrl)) &&
    Boolean(row.phonetic || row.audioUrl)
  );
}

function isDictionaryEntry(value: unknown): value is DictionaryEntry {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.word === "string" &&
    typeof row.lemma === "string" &&
    typeof row.meaning === "string" &&
    !!row.meaning.trim() &&
    typeof row.phonetic === "string" &&
    typeof row.type === "string" &&
    (row.source === "dictionaryapi.dev" || row.source === "Wiktionary") &&
    (row.language === "en" || row.language === "zh") &&
    (row.audioUrl === undefined || isTrustedAudioUrl(row.audioUrl)) &&
    (row.pronunciations === undefined ||
      (Array.isArray(row.pronunciations) &&
        row.pronunciations.every(isPronunciation))) &&
    (row.attribution === undefined ||
      (Array.isArray(row.attribution) &&
        row.attribution.every(
          (item: unknown) =>
            !!item &&
            typeof item === "object" &&
            typeof (item as Record<string, unknown>).name === "string" &&
            typeof (item as Record<string, unknown>).url === "string" &&
            (item as Record<string, string>).url.startsWith("https://"),
        )))
  );
}
