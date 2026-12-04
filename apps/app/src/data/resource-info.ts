import data from "@selah/content/resource-manifest.json";
import thaiKjv from "@selah/content/thai-kjv.json";
import type { Locale } from "../domain/models";

interface ResourceVersion {
  id: string;
  name: string;
  voiceType?: string;
  reader?: string;
  attribution?: string;
  audioSource?: string;
}
interface ResourceManifest {
  resourceSet?: string;
  recordings: number;
  alignedRecordings: number;
  partialRecordings?: number;
  missingFragmentCount?: number;
  missingVerseCount?: number;
  pendingRecordings: number;
  reviewRecordings: number;
  providerTimingRecordings?: number;
  localTimingRecordings?: number;
  verseFileRecordings?: number;
  timedTextFormat?: string;
  versions: Record<Locale, ResourceVersion>;
  comparisonVersions?: { id: string; language: string; label: string }[];
}
export const resourceManifest = data as ResourceManifest;
export const englishVersion = resourceManifest.versions.en.id.toUpperCase();
export function audioVersionLabel(locale: Locale): string {
  return locale === "en"
    ? `English · ${englishVersion}`
    : resourceManifest.versions.zh.voiceType === "synthetic"
      ? "中文 · 和合本 · 合成朗读"
      : "中文 · 和合本 · 真人朗读";
}
export const isWebsiteResource =
  resourceManifest.resourceSet === "chineseandenglishbible-v2";
const isWangTaofengMandarin =
  resourceManifest.versions.zh.audioSource?.includes("hcny.org") ?? false;
export const narrationDescription = isWebsiteResource
  ? isWangTaofengMandarin
    ? {
        zh: "英文：NIV dramatized 真人录音；中文：王涛峰（磐石有声事工）普通话真人录音。",
        en: "English: NIV dramatized narration. Mandarin: Wang Taofeng (Rock Audio Ministry) human narration.",
      }
    : {
        zh: "英文：NIV dramatized 真人录音；中文：WordProject 普通话真人录音。",
        en: "English: NIV dramatized narration. Mandarin: WordProject human narration.",
      }
  : {
      zh: "英文：Barry Hays 真人录音；中文：Unique Bible App 普通话合成朗读。",
      en: "English: Barry Hays, human narration. Mandarin: Unique Bible App, synthetic narration.",
    };
const audioAndTextLinks = isWebsiteResource
  ? [
      {
        title: "中英文圣经 · 当前经文来源",
        url: "https://chineseandenglishbible.com/",
      },
      {
        title: "NIV · BibleGateway 录音",
        url: "https://www.biblegateway.com/audio/",
      },
      isWangTaofengMandarin
        ? {
            title: "和合本 · 王涛峰（磐石有声事工）普通话录音",
            url: "https://hcny.org/audible",
          }
        : {
            title: "和合本 · WordProject 普通话录音",
            url: "https://www.wordproject.org/bibles/audio/04_chinese/",
          },
    ]
  : ([
      {
        title: "BSB · 文字与授权 / Text & license",
        url: "https://berean.bible/terms.htm",
      },
      {
        title: "BSB · Barry Hays 真人录音 / Human narration",
        url: "https://bereanbible.com/audio/",
      },
      {
        title: "AO Lab · 配套时间轴 / Audio timings",
        url: "https://bible.helloao.org/docs/reference/translations/standard.html",
      },
      {
        title: "中文逐节 MP3 · Eliran Wong / Unique Bible App",
        url: "https://github.com/eliranwong/MP3_ChineseUnionVersion_mandarin",
      },
      {
        title: "中文录音授权 · CC BY 4.0",
        url: "https://creativecommons.org/licenses/by/4.0/",
      },
    ] as const);

export const resourceLinks = [
  ...audioAndTextLinks,
  {
    title: `${thaiKjv.attribution} · ${thaiKjv.license}`,
    url: thaiKjv.textSource,
  },
];
