import { expect, it } from "vitest";
import { ContentService } from "../src/content/content.service";
import type { ContentRepository } from "../src/infrastructure/content.repository";
import type { StateRepository } from "../src/infrastructure/state.repository";
import type { HymnsService } from "../src/hymns/hymns.service";

const verse = (number: number) => ({
  number,
  en: `en ${number}`,
  zh: `zh ${number}`,
});
const content = {
  books: [
    {
      id: "genesis",
      en: "Genesis",
      zh: "创世记",
      testament: "old",
      chapters: [[verse(1), verse(2)], [verse(1)]],
    },
    {
      id: "exodus",
      en: "Exodus",
      zh: "出埃及记",
      testament: "old",
      chapters: [[verse(1)]],
    },
    {
      id: "ruth",
      en: "Ruth",
      zh: "路得记",
      testament: "old",
      chapters: [[verse(1)]],
    },
  ],
  catalog: {
    "genesis:1:en": { duration: 1, path: "/a.mp3", alignmentStatus: "aligned" },
    "genesis:1:zh": { duration: 1, path: "/a.mp3", alignmentStatus: "aligned" },
    "genesis:2:zh": { duration: 1, path: "/a.mp3", alignmentStatus: "pending" },
    "exodus:1:en": { duration: 1, path: "/a.mp3", alignmentStatus: "aligned" },
  },
  manifest: {},
} as unknown as ContentRepository;
const service = new ContentService(
  content,
  { get: () => ({ reviews: {} }) } as unknown as StateRepository,
  {} as HymnsService,
);

it("counts recordings per book, including books with none", () => {
  expect(service.books().map(({ id, recordings }) => [id, recordings])).toEqual(
    [
      ["genesis", 3],
      ["exodus", 1],
      ["ruth", 0],
    ],
  );
});

it("looks recordings up by key and rejects unknown keys", () => {
  expect(service.recording("genesis:2:zh")).toMatchObject({
    key: "genesis:2:zh",
    bookId: "genesis",
    chapter: 2,
    locale: "zh",
    bookZh: "创世记",
  });
  expect(() => service.recording("genesis:9:en")).toThrow("音频记录不存在");
});

it("validates review keys for recordings and verses only", () => {
  expect(service.validReviewKey("exodus:1:en")).toBe(true);
  expect(service.validReviewKey("genesis:2:1")).toBe(true);
  expect(service.validReviewKey("genesis:2:2")).toBe(false);
  expect(service.validReviewKey("nope:1:1")).toBe(false);
});
