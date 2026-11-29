import { expect, it } from "vitest";
import type { ReviewRecord } from "../src/domain/models";
import { createWord, scheduleReview } from "../src/domain/vocabulary";
import {
  advanceStudy,
  advanceSpelling,
  createStudySession,
  getStudyPlan,
  gradeStudy,
  removeFromStudy,
  revealStudy,
  startSpelling,
  submitSpelling,
  undoStudy,
} from "../src/domain/word-study";
import { memoryCurve, recallProbability } from "../src/domain/word-memory";

const now = new Date("2026-11-29T08:00:00Z");
const yesterday = new Date("2026-11-28T08:00:00Z");
const saved = (word: string) => createWord(word, "词义", "", "", yesterday);

it("only applies the daily new-word limit to new words and prioritizes due relearning across midnight", () => {
  const first = saved("first");
  const old = { ...saved("old"), repetitions: 2 };
  const lapse = saved("lapse");
  const history: ReviewRecord[] = [
    { wordId: lapse.id, rating: "again", at: yesterday.toISOString() },
  ];
  const plan = getStudyPlan([first, old, lapse], history, 0, now);
  expect(plan.review.map((word) => word.id)).toEqual([lapse.id, old.id]);
  expect(plan.newWords).toEqual([]);
  expect(getStudyPlan([first, old, lapse], history, 1, now).newWords).toEqual([
    first,
  ]);
});

it("separates first exposure from the recall pass and ignores stale grading actions", () => {
  const study = createStudySession("learn", [saved("one"), saved("two")]);
  expect(study.steps).toEqual([
    { wordId: "one", kind: "study" },
    { wordId: "two", kind: "study" },
    { wordId: "one", kind: "recall" },
    { wordId: "two", kind: "recall" },
  ]);
  const recall = advanceStudy(advanceStudy(study, 0), 1);
  expect(gradeStudy(recall, 2, "again")).toBe(recall);
  const answered = gradeStudy(revealStudy(recall, 2), 2, "again");
  expect(answered.ratings).toEqual({ one: "again" });
  expect(gradeStudy(answered, 2, "good")).toBe(answered);
  expect(JSON.parse(JSON.stringify(answered)).cursor).toBe(3);
});

it("retests a corrected spelling after another word and only counts independent recall", () => {
  let spelling = startSpelling(["shepherd", "grace"]);
  spelling = submitSpelling(spelling, "shepherd", "shepherd", "sheperd");
  expect(spelling.feedback).toEqual({ status: "wrong", input: "sheperd" });
  spelling = advanceSpelling(spelling, "shepherd");
  expect(spelling.queue[0]).toBe("shepherd");
  spelling = submitSpelling(spelling, "shepherd", "shepherd", "shepherd");
  expect(spelling.feedback?.status).toBe("corrected");
  spelling = advanceSpelling(spelling, "shepherd");
  expect(spelling.queue).toEqual(["grace", "shepherd"]);
  expect(spelling.mastered).toEqual([]);
  spelling = advanceSpelling(
    submitSpelling(spelling, "grace", "grace", " Grace "),
    "grace",
  );
  spelling = advanceSpelling(
    submitSpelling(spelling, "shepherd", "shepherd", "shepherd"),
    "shepherd",
  );
  expect(spelling.queue).toEqual([]);
  expect(spelling.mastered).toEqual(["grace", "shepherd"]);
});

it("defers a single corrected word to a later spelling round", () => {
  let spelling = startSpelling(["grace"]);
  spelling = advanceSpelling(
    submitSpelling(spelling, "grace", "grace", "grey"),
    "grace",
  );
  spelling = advanceSpelling(
    submitSpelling(spelling, "grace", "grace", "grace"),
    "grace",
  );
  expect(spelling).toMatchObject({
    queue: [],
    deferred: ["grace"],
    mastered: [],
  });
});

it("replays legacy scores in timestamp order after a device clock correction", () => {
  const first = new Date("2026-11-24T08:00:00Z");
  const word = {
    ...createWord("grace", "恩典", "", "", first),
    repetitions: 2,
  };
  const history: ReviewRecord[] = [
    { wordId: word.id, rating: "good", at: "2026-11-27T08:00:00Z" },
    { wordId: word.id, rating: "good", at: "2026-11-25T08:00:00Z" },
  ];
  const updated = scheduleReview(word, "good", now, history);
  expect(updated.firstReviewedAt).toBe("2026-11-25T08:00:00Z");
  expect(updated.memory?.reviews).toBe(3);
});

it("keeps the legacy due date until a real rating and schedules and predicts with FSRS", () => {
  const old = {
    ...saved("grace"),
    repetitions: 2,
    interval: 6,
    dueAt: now.toISOString(),
  };
  const history: ReviewRecord[] = [
    { wordId: old.id, rating: "good", at: yesterday.toISOString() },
  ];
  expect(recallProbability(old, now)).toBeNull();
  expect(memoryCurve(old, now)).toBeNull();
  const next = scheduleReview(old, "good", now, history);
  expect(old.dueAt).toBe(now.toISOString());
  expect(next.memory?.lastReview).toBe(now.toISOString());
  const due = new Date(next.dueAt);
  expect(recallProbability(next, due)).toBeCloseTo(0.9, 1);
  expect(memoryCurve(next, now)?.points.at(-1)?.probability).toBeCloseTo(
    recallProbability(next, due)!,
    7,
  );
  const lapse = scheduleReview(next, "again", due);
  expect(Date.parse(lapse.dueAt) - due.getTime()).toBe(10 * 60_000);
});

it("undoes a recall step and prunes undo history when a word is deleted", () => {
  const first = saved("one");
  const second = saved("two");
  const session = createStudySession("review", [first, second]);
  const graded = {
    ...gradeStudy(revealStudy(session, 0), 0, "good"),
    undo: [{ cursor: 0, word: first, reviewAt: now.toISOString() }],
  };
  const undone = undoStudy(graded);
  expect(undone?.session.cursor).toBe(0);
  expect(undone?.session.revealed).toBe(true);
  expect(undone?.session.ratings).toEqual({});
  expect(undone?.entry.word.id).toBe(first.id);

  const afterRemove = removeFromStudy(graded, first.id);
  expect(undoStudy(afterRemove)).toBeNull();
});
