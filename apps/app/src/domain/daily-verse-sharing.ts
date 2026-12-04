export interface DailyVerseSharePayload {
  date: string;
  artworkId?: string;
  reference: string;
  primaryText: string;
  secondaryText: string;
  primaryLocale: "zh" | "en";
}
export type ShareImageFormat = "square" | "portrait";
export const sharePaper = "#FDFBF4";
export const shareInk = "#23352B";
export const shareMutedInk = "#405B48";
export const shareImageGradient = [
  sharePaper,
  "rgba(253,251,244,.82)",
  "rgba(253,251,244,.38)",
  "rgba(253,251,244,.08)",
  "rgba(253,251,244,0)",
] as const;
export const shareGradientLocations = [0, 0.2, 0.55, 0.83, 1] as const;
export const scriptureBackdropGradient = [
  "rgba(253,251,244,.92)",
  "rgba(253,251,244,.85)",
  "rgba(253,251,244,.81)",
  "rgba(253,251,244,.89)",
  sharePaper,
] as const;
export const scriptureBackdropLocations = [0, 0.32, 0.65, 0.88, 1] as const;

const artworkStart = Date.UTC(2026, 11, 4);
const dayMilliseconds = 86_400_000;

export function dailyArtworkIndex(date: string, count: number): number {
  const day =
    (Date.parse(`${date}T00:00:00Z`) - artworkStart) / dayMilliseconds;
  return Number.isFinite(day) ? ((day % count) + count) % count : 0;
}

export interface ShareTextBlock {
  lines: string[];
  fontSize: number;
  lineHeight: number;
  y: number;
  secondary?: boolean;
}
export type TextMeasure = (text: string, fontSize: number) => number;

/** Break at English words and Chinese characters, keeping closing punctuation with its text. */
export function wrapShareText(
  text: string,
  width: number,
  size: number,
  measure: TextMeasure,
): string[] {
  return text.split("\n").flatMap((paragraph) => {
    const tokens =
      paragraph.match(
        /\s+|(?:[A-Za-z0-9’'\u00c0-\u024f]+|\S)[，。！？、；：）》」』】”’.,!?;:]*/gu,
      ) ?? [];
    const lines: string[] = [];
    let line = "";
    for (const token of tokens) {
      if (measure(line + token, size) <= width) {
        line += token;
        continue;
      }
      if (!token.trim()) continue;
      if (line.trim()) {
        lines.push(line.trimEnd());
        line = "";
      }
      for (const char of token.trimStart()) {
        if (line && measure(line + char, size) > width) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    if (line.trim() || !lines.length) lines.push(line.trimEnd());
    return lines;
  });
}
export const estimateShareText: TextMeasure = (text, size) =>
  Array.from(text).reduce(
    (sum, char) =>
      sum +
      (/[^\u0000-\u024f]/u.test(char)
        ? 1.05
        : /[MW@]/.test(char)
          ? 0.98
          : 0.67),
    0,
  ) * size;

export function layoutShareText(
  payload: DailyVerseSharePayload,
  format: ShareImageFormat,
  measure: TextMeasure = estimateShareText,
) {
  const square = format === "square";
  const height = square ? 1080 : 1920;
  const photoHeight = square ? 440 : 790;
  const photoY = height - photoHeight;
  const scriptureTop = 190;
  const referenceY = photoY - 100;
  const available = referenceY - scriptureTop - 42;
  let size = square ? 56 : 68;
  let primary: string[] = [];
  let secondary: string[] = [];
  let total = Infinity;
  // No truncation: reduce until every line fits, including exceptionally long verses.
  while (size > 0.5) {
    primary = wrapShareText(payload.primaryText, 888, size, measure);
    secondary = wrapShareText(payload.secondaryText, 888, size * 0.76, measure);
    total =
      primary.length * size * 1.48 +
      secondary.length * size * 0.76 * 1.48 +
      112;
    if (total <= available) break;
    size *= 0.95;
  }
  const y = scriptureTop + (available - total) / 2;
  const blocks: ShareTextBlock[] = [
    { lines: primary, fontSize: size, lineHeight: size * 1.48, y },
    {
      lines: secondary,
      fontSize: size * 0.76,
      lineHeight: size * 0.76 * 1.48,
      y: y + primary.length * size * 1.48 + 76,
      secondary: true,
    },
  ];
  return {
    width: 1080,
    height,
    blocks,
    referenceY,
    dateY: referenceY + 42,
    photoY,
    photoHeight,
    photoBlendHeight: Math.round(photoHeight * 0.16),
    primaryVersion: payload.primaryLocale === "zh" ? "和合本" : "NIV",
    secondaryVersion: payload.primaryLocale === "zh" ? "NIV" : "和合本",
  };
}
export function shareImageFilename(
  payload: DailyVerseSharePayload,
  format: ShareImageFormat,
) {
  return `selah-${payload.date.replace(/[^0-9-]/g, "")}-${format}.png`;
}
