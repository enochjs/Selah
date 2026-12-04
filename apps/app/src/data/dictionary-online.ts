import { compatibleFetch } from "./update-compatibility";
import { lookupOfflinePronunciations } from "./dictionary-pronunciations";
import type {
  DictionaryEntry,
  DictionaryPronunciation,
} from "../domain/dictionary";

const TRUSTED_AUDIO_PREFIX =
  "https://api.dictionaryapi.dev/media/pronunciations/en/";
const REGION_TAGS = new Set([
  "us",
  "uk",
  "gb",
  "au",
  "nz",
  "ca",
  "ie",
  "za",
  "in",
  "scot",
  "wales",
]);

type AudioRegionKind = "us" | "uk" | "both" | "regional" | "other";

interface AudioCandidate {
  audioUrl: string;
  phonetic?: string;
  attribution: { name: string; url: string }[];
}

export function classifyAudioAccent(audioUrl: string): AudioRegionKind {
  const filename = audioUrl
    .split("?")[0]
    .split("/")
    .pop()
    ?.replace(/\.(?:mp3|ogg|wav)$/i, "")
    .toLowerCase();
  if (!filename) return "other";
  const parts = filename.split("-");
  const tags = new Set<string>();
  for (let index = parts.length - 1; index >= 1; index--) {
    const token = parts[index];
    if (REGION_TAGS.has(token)) {
      tags.add(token === "gb" ? "uk" : token);
    } else if (/^\d+$/.test(token)) {
      continue;
    } else {
      break;
    }
  }
  const hasUs = tags.has("us");
  const hasUk = tags.has("uk");
  if (hasUs && hasUk) return "both";
  if (hasUs) return "us";
  if (hasUk) return "uk";
  if (tags.size > 0) return "regional";
  return "other";
}

function pickAudioCandidate(
  primary: AudioCandidate[],
  shared: AudioCandidate[],
): AudioCandidate | undefined {
  return (
    primary.find((item) => item.phonetic) ??
    primary[0] ??
    shared.find((item) => item.phonetic) ??
    shared[0]
  );
}

let toTraditional: ((word: string) => string) | undefined;

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
function license(value: unknown): { name: string; url: string }[] {
  const row = object(value);
  return row &&
    typeof row.name === "string" &&
    typeof row.url === "string" &&
    row.url.startsWith("https://")
    ? [{ name: row.name, url: row.url }]
    : [];
}

/** Only the selected word leaves the device; saved notes and verses stay local. */
export async function lookupOnline(
  word: string,
  language = "en",
): Promise<DictionaryEntry | null> {
  const baseLanguage = language.split("-")[0].toLowerCase();
  const useEnglishDictionary =
    baseLanguage === "en" && /^[a-z'-]+$/i.test(word);
  const endpoint = useEnglishDictionary
    ? "https://api.dictionaryapi.dev/api/v2/entries"
    : "https://freedictionaryapi.com/api/v1/entries";
  let headword = word;
  if (baseLanguage === "zh") {
    if (!toTraditional) {
      const { Converter } = await import("opencc-js/cn2t");
      toTraditional = Converter({ from: "cn", to: "t" });
    }
    headword = toTraditional(word);
  }
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    useEnglishDictionary ? 6000 : 12000,
  );
  try {
    for (const candidate of new Set([headword, word])) {
      const response = await compatibleFetch(
        `${endpoint}/${encodeURIComponent(baseLanguage)}/${encodeURIComponent(candidate)}`,
        {
          signal: controller.signal,
          credentials: "omit",
        },
      );
      if (response.status === 404) continue;
      if (!response.ok) throw new Error("Dictionary temporarily unavailable");
      const payload: unknown = await response.json();
      if (useEnglishDictionary) {
        const entry = parseOnlineEntry(word, payload);
        if (!entry) throw new Error("Invalid dictionary response");
        return entry;
      }
      const entry = parseWiktionaryEntry(candidate, baseLanguage, payload);
      if (entry) return { ...entry, word };
    }
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export function parseWiktionaryEntry(
  word: string,
  language: string,
  payload: unknown,
): DictionaryEntry | null {
  const result = object(payload);
  if (typeof result?.word !== "string" || !Array.isArray(result.entries))
    throw new Error("Invalid dictionary response");
  const meanings = new Set<string>();
  const types = new Set<string>();
  let phonetic = "";
  for (const value of result.entries) {
    const row = object(value);
    if (object(row?.language)?.code !== language || !Array.isArray(row?.senses))
      continue;
    const type = typeof row.partOfSpeech === "string" ? row.partOfSpeech : "";
    for (const value of row.senses.slice(0, 3)) {
      const definition = object(value)?.definition;
      if (typeof definition === "string" && definition.trim()) {
        meanings.add(type ? `${type}. ${definition}` : definition);
        if (type) types.add(type);
      }
    }
    if (!phonetic && Array.isArray(row.pronunciations)) {
      const sound = row.pronunciations
        .map(object)
        .find((item) => item?.type === "ipa" && typeof item.text === "string");
      if (typeof sound?.text === "string") phonetic = sound.text;
    }
  }
  if (!meanings.size) return null;
  const source = object(result.source);
  const attribution = license(source?.license);
  if (
    typeof source?.url === "string" &&
    source.url.startsWith("https://en.wiktionary.org/")
  )
    attribution.unshift({ name: "Wiktionary", url: source.url });
  return {
    word,
    lemma: word,
    meaning: [...meanings].slice(0, 6).join("\n"),
    phonetic,
    type: [...types].join(", "),
    source: "Wiktionary",
    language: "en",
    attribution,
  };
}

export function parseOnlineEntry(
  word: string,
  payload: unknown,
): DictionaryEntry | null {
  if (!Array.isArray(payload)) return null;
  const rows = payload
    .map(object)
    .filter(
      (row) =>
        row !== null &&
        typeof row.word === "string" &&
        row.word.toLowerCase() === word.toLowerCase(),
    );
  const meanings: string[] = [];
  const types = new Set<string>();
  const attribution: { name: string; url: string }[] = [];
  const usExclusive: AudioCandidate[] = [];
  const ukExclusive: AudioCandidate[] = [];
  const sharedUsUk: AudioCandidate[] = [];
  const otherAudio: AudioCandidate[] = [];
  const fallbackTexts = new Set<string>();
  let hasRegionalAudio = false;
  for (const row of rows) {
    if (!row) continue;
    attribution.push(...license(row.license));
    if (Array.isArray(row.sourceUrls))
      for (const url of row.sourceUrls)
        if (typeof url === "string" && url.startsWith("https://"))
          attribution.push({ name: "Wiktionary", url });
    if (typeof row.phonetic === "string" && row.phonetic.trim())
      fallbackTexts.add(row.phonetic.trim());
    if (Array.isArray(row.phonetics))
      for (const value of row.phonetics) {
        const sound = object(value);
        const text =
          typeof sound?.text === "string" && sound.text.trim()
            ? sound.text.trim()
            : undefined;
        if (text) fallbackTexts.add(text);
        if (
          typeof sound?.audio === "string" &&
          sound.audio.startsWith(TRUSTED_AUDIO_PREFIX)
        ) {
          const itemAttribution = [...license(sound.license)];
          if (
            typeof sound.sourceUrl === "string" &&
            sound.sourceUrl.startsWith("https://")
          )
            itemAttribution.push({ name: "Audio source", url: sound.sourceUrl });
          const candidate: AudioCandidate = {
            audioUrl: sound.audio,
            phonetic: text,
            attribution: itemAttribution,
          };
          const kind = classifyAudioAccent(sound.audio);
          if (kind === "us") usExclusive.push(candidate);
          else if (kind === "uk") ukExclusive.push(candidate);
          else if (kind === "both") sharedUsUk.push(candidate);
          else if (kind === "regional") hasRegionalAudio = true;
          else otherAudio.push(candidate);
        }
      }
    if (Array.isArray(row.meanings))
      for (const value of row.meanings) {
        const meaning = object(value);
        if (!meaning || !Array.isArray(meaning.definitions)) continue;
        const type =
          typeof meaning.partOfSpeech === "string" ? meaning.partOfSpeech : "";
        if (type) types.add(type);
        for (const definition of meaning.definitions.slice(0, 2)) {
          const def = object(definition);
          if (typeof def?.definition === "string" && def.definition.trim())
            meanings.push(`${type ? `${type}. ` : ""}${def.definition}`);
        }
      }
  }
  if (!meanings.length) return null;

  const usPick = pickAudioCandidate(usExclusive, sharedUsUk);
  const ukPick = pickAudioCandidate(ukExclusive, sharedUsUk);
  const offline = lookupOfflinePronunciations(word.toLowerCase());
  const soleFallbackText =
    fallbackTexts.size === 1 && !hasRegionalAudio
      ? [...fallbackTexts][0]
      : undefined;

  const pronunciations: DictionaryPronunciation[] = [];
  const usPhonetic =
    usPick?.phonetic ||
    offline.us ||
    (usPick && !ukPick && !offline.uk ? soleFallbackText : undefined);
  if (usPhonetic || usPick) {
    pronunciations.push({
      accent: "us",
      ...(usPhonetic ? { phonetic: usPhonetic } : {}),
      ...(usPick ? { audioUrl: usPick.audioUrl } : {}),
    });
    if (usPick) attribution.push(...usPick.attribution);
  }
  const ukPhonetic =
    ukPick?.phonetic ||
    offline.uk ||
    (ukPick && !usPick && !offline.us ? soleFallbackText : undefined);
  if (ukPhonetic || ukPick) {
    pronunciations.push({
      accent: "uk",
      ...(ukPhonetic ? { phonetic: ukPhonetic } : {}),
      ...(ukPick ? { audioUrl: ukPick.audioUrl } : {}),
    });
    if (ukPick) attribution.push(...ukPick.attribution);
  }
  if (!pronunciations.length) {
    const untagged =
      otherAudio.find((item) => item.phonetic) ?? otherAudio[0];
    const fallbackPhonetic = untagged?.phonetic || [...fallbackTexts][0];
    if (fallbackPhonetic || untagged) {
      pronunciations.push({
        accent: "other",
        ...(fallbackPhonetic ? { phonetic: fallbackPhonetic } : {}),
        ...(untagged ? { audioUrl: untagged.audioUrl } : {}),
      });
      if (untagged) attribution.push(...untagged.attribution);
    }
  }

  const primary = pronunciations[0];
  return {
    word,
    lemma: word,
    meaning: meanings.slice(0, 6).join("\n"),
    phonetic: primary?.phonetic ?? "",
    type: [...types].join(", "),
    audioUrl: primary?.audioUrl,
    ...(pronunciations.length ? { pronunciations } : {}),
    source: "dictionaryapi.dev",
    language: "en",
    attribution: [
      ...new Map(
        [...attribution].reverse().map((item) => [item.url, item]),
      ).values(),
    ].reverse(),
  };
}
