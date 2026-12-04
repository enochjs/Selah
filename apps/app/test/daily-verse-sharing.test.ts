import { describe, expect, it } from "vitest";
import {
  dailyArtworkIndex,
  layoutShareText,
  wrapShareText,
  estimateShareText,
  type DailyVerseSharePayload,
} from "../src/domain/daily-verse-sharing";
const payload: DailyVerseSharePayload = {
  date: "2026-11-02",
  reference: "诗篇 119:105",
  primaryText: "你的话是我脚前的灯，是我路上的光。",
  secondaryText: "Your word is a lamp for my feet, a light on my path.",
  primaryLocale: "zh",
};
describe("daily verse image layout", () => {
  it("preserves long bilingual scripture and keeps every line within the artwork", () => {
    for (const format of ["square", "portrait"] as const) {
      const long = {
        ...payload,
        primaryText: payload.primaryText.repeat(18),
        secondaryText: payload.secondaryText.repeat(18),
      };
      const layout = layoutShareText(long, format);
      for (const [index, block] of layout.blocks.entries()) {
        expect(block.lines.join("").replace(/\s/g, "")).toBe(
          (index === 0 ? long.primaryText : long.secondaryText).replace(
            /\s/g,
            "",
          ),
        );
        expect(block.y).toBeGreaterThan(190);
        expect(
          block.y + 32 + block.lines.length * block.lineHeight,
        ).toBeLessThan(layout.referenceY);
        for (const line of block.lines)
          expect(estimateShareText(line, block.fontSize)).toBeLessThanOrEqual(
            888.01,
          );
      }
    }
  });
  it("wraps English at word boundaries and handles a word wider than a line", () => {
    const measure = (text: string) => text.length;
    expect(wrapShareText("Your word is a lamp", 9, 1, measure)).toEqual([
      "Your word",
      "is a lamp",
    ]);
    expect(wrapShareText("abcdefghijkl", 5, 1, measure)).toEqual([
      "abcde",
      "fghij",
      "kl",
    ]);
  });
  it("keeps closing Chinese punctuation with the preceding character", () => {
    const measure = (text: string) => text.length;
    expect(wrapShareText("天地万物，皆出于他。", 4, 1, measure)).toEqual([
      "天地万",
      "物，皆出",
      "于他。",
    ]);
  });
  it("labels both translations according to the primary reading language", () => {
    expect(layoutShareText(payload, "square").primaryVersion).toBe("和合本");
    expect(
      layoutShareText({ ...payload, primaryLocale: "en" }, "portrait")
        .secondaryVersion,
    ).toBe("和合本");
  });
});

it("rotates across month boundaries without repeating any of the 38 backgrounds", () => {
  const first = Date.UTC(2026, 11, 4);
  const dateAt = (offset: number) =>
    new Date(first + offset * 86400000).toISOString().slice(0, 10);
  expect(
    new Set(
      Array.from({ length: 38 }, (_, index) =>
        dailyArtworkIndex(dateAt(index), 38),
      ),
    ).size,
  ).toBe(38);
  expect(dailyArtworkIndex(dateAt(38), 38)).toBe(
    dailyArtworkIndex(dateAt(0), 38),
  );
  expect(dailyArtworkIndex(dateAt(-1), 38)).toBe(
    dailyArtworkIndex(dateAt(37), 38),
  );
});

it.each(["square", "portrait"] as const)(
  "reserves a separate photo with a short transition for %s",
  (format) => {
    const layout = layoutShareText(payload, format);
    expect(layout.photoY).toBeGreaterThan(layout.dateY + 22);
    expect(layout.photoY + layout.photoHeight).toBe(layout.height);
    expect(layout.photoBlendHeight).toBeLessThanOrEqual(
      layout.photoHeight * 0.21,
    );
    expect(layout.photoHeight / layout.height).toBeGreaterThan(0.29);
  },
);
