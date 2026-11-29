import { createEmptyCard, fsrs, Rating, type CardInput } from "ts-fsrs";
import type { ReviewRating, ReviewRecord, VocabularyWord } from "./models";

export const TARGET_RECALL = 0.9;
const dayMs = 86_400_000;
const engine = fsrs({
  request_retention: TARGET_RECALL,
  enable_fuzz: false,
  enable_short_term: true,
  learning_steps: ["10m"],
  relearning_steps: ["10m"],
});
const grades = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
} as const;

export function scheduleReview(
  word: VocabularyWord,
  rating: ReviewRating,
  now = new Date(),
  history: readonly ReviewRecord[] = [],
): VocabularyWord {
  const memory = word.memory;
  let card: CardInput;
  let firstReviewedAt = word.firstReviewedAt ?? memory?.lastReview;
  if (memory) {
    card = {
      due: word.dueAt,
      stability: memory.stability,
      difficulty: memory.difficulty,
      state: memory.state,
      last_review: memory.lastReview,
      elapsed_days: memory.elapsedDays,
      scheduled_days: memory.scheduledDays,
      learning_steps: memory.learningSteps,
      reps: memory.reviews,
      lapses: memory.lapses,
    };
  } else {
    const created = Date.parse(word.createdAt);
    card = createEmptyCard(new Date(Math.min(created, now.getTime())));
    const previous = history
      .filter((record) => {
        const at = Date.parse(record.at);
        return (
          record.wordId === word.id && at >= created && at <= now.getTime()
        );
      })
      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    for (const record of previous) {
      firstReviewedAt ??= record.at;
      card = engine.next(card, new Date(record.at), grades[record.rating]).card;
    }
  }
  const at = new Date(
    Math.max(now.getTime(), memory ? Date.parse(memory.lastReview) : 0),
  );
  const next = engine.next(card, at, grades[rating]).card;
  return {
    ...word,
    firstReviewedAt: firstReviewedAt ?? at.toISOString(),
    dueAt: next.due.toISOString(),
    repetitions: rating === "again" ? 0 : word.repetitions + 1,
    interval: next.scheduled_days,
    memory: {
      lastReview: at.toISOString(),
      stability: next.stability,
      difficulty: next.difficulty,
      state: next.state,
      elapsedDays: next.elapsed_days,
      scheduledDays: next.scheduled_days,
      learningSteps: next.learning_steps,
      reviews: next.reps,
      lapses: next.lapses,
    },
  };
}

export function recallProbability(
  word: VocabularyWord,
  now: Date,
): number | null {
  if (!word.memory || word.memory.stability <= 0) return null;
  const days = Math.max(
    0,
    (now.getTime() - Date.parse(word.memory.lastReview)) / dayMs,
  );
  return engine.forgetting_curve(days, word.memory.stability);
}

export function memoryCurve(word: VocabularyWord, now: Date) {
  if (!word.memory) return null;
  const start = Date.parse(word.memory.lastReview);
  const due = Math.max(start, Date.parse(word.dueAt));
  const current = Math.max(start, now.getTime());
  const end = Math.max(due, current, start + 60_000);
  const duration = end - start;
  return {
    points: Array.from({ length: 33 }, (_, index) => {
      const fraction = index / 32;
      return {
        fraction,
        probability: recallProbability(
          word,
          new Date(start + fraction * duration),
        )!,
      };
    }),
    todayFraction: (current - start) / duration,
    dueFraction: (due - start) / duration,
  };
}
