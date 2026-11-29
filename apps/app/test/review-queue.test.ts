import { it, expect } from "vitest";
import { createWord } from "../src/domain/vocabulary";
import { getStudyPlan } from "../src/domain/word-study";
import type { ReviewRecord } from "../src/domain/models";
it("allows forgotten cards after 10 minutes even when today’s introduction limit is reached", () => {
  const now = new Date("2026-10-20T08:11:00Z");
  const word = {
    ...createWord("shepherd", "", "", "", new Date("2026-10-19T08:00:00Z")),
    dueAt: "2026-10-20T08:10:00Z",
  };
  const reviews: ReviewRecord[] = [
    { wordId: word.id, rating: "again", at: "2026-10-20T08:00:00Z" },
  ];
  expect(getStudyPlan([word], reviews, 1, now).review.map((w) => w.id)).toEqual(
    ["shepherd"],
  );
});
it("prioritizes relearning and prevents unseen cards from exceeding the daily quota", () => {
  const now = new Date("2026-10-20T08:11:00Z");
  const word = {
    ...createWord("forgotten", "", "", "", new Date("2026-10-19T08:00:00Z")),
    dueAt: "2026-10-20T08:10:00Z",
  };
  const unseen = createWord("new", "", "", "", now);
  const reviews: ReviewRecord[] = [
    { wordId: word.id, rating: "again", at: "2026-10-20T08:00:00Z" },
  ];
  expect(
    getStudyPlan([unseen, word], reviews, 1, now).review.map((w) => w.id),
  ).toEqual(["forgotten"]);
});
it("does not include forgotten cards before they are due", () => {
  const now = new Date("2026-10-20T08:05:00Z");
  const word = {
    ...createWord("waiting", "", "", "", new Date("2026-10-19T08:00:00Z")),
    dueAt: "2026-10-20T08:10:00Z",
  };
  const reviews: ReviewRecord[] = [
    { wordId: word.id, rating: "again", at: "2026-10-20T08:00:00Z" },
  ];
  expect(getStudyPlan([word], reviews, 1, now).review).toHaveLength(0);
});
