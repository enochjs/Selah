import type { ReviewRating, ReviewRecord, VocabularyWord } from "./models";
import { dueWords, localDateKey } from "./vocabulary";

export const STUDY_BATCH_SIZE = 10;
export type RecallMode = "learn" | "review";
export type StudyMode = RecallMode | "spelling";
export type StudyStep = { wordId: string; kind: "study" | "recall" };
export type SpellingStatus = "wrong" | "corrected" | "independent";
export type SpellingRecord = {
  wordId: string;
  at: string;
  status: SpellingStatus;
};

export interface SpellingSession {
  queue: string[];
  mastered: string[];
  deferred: string[];
  correcting: boolean;
  feedback: { status: SpellingStatus; input: string } | null;
  turn: number;
}

export interface StudyUndoEntry {
  cursor: number;
  word: VocabularyWord;
  previousRating?: ReviewRating;
  reviewAt: string;
}

export interface StudySession {
  steps: StudyStep[];
  cursor: number;
  revealed: boolean;
  ratings: Record<string, ReviewRating>;
  undo?: StudyUndoEntry[];
  spelling?: SpellingSession;
}

export function shouldShowHomeVocabulary(
  wordCount: number,
  showHomeVocabulary: boolean,
): boolean {
  return showHomeVocabulary && wordCount > 0;
}

export function getStudyPlan(
  words: VocabularyWord[],
  reviews: ReviewRecord[],
  dailyGoal: number,
  now = new Date(),
) {
  const firstByWord = new Map<string, string>();
  const latestByWord = new Map<string, ReviewRecord>();
  const createdByWord = new Map(
    words.map((word) => [word.id, Date.parse(word.createdAt)]),
  );
  for (const record of reviews) {
    const createdAt = createdByWord.get(record.wordId);
    if (createdAt === undefined || !(Date.parse(record.at) >= createdAt))
      continue;
    if (!firstByWord.has(record.wordId))
      firstByWord.set(record.wordId, record.at);
    latestByWord.set(record.wordId, record);
  }
  const today = localDateKey(now);
  const firstReview = (word: VocabularyWord) =>
    word.firstReviewedAt ?? firstByWord.get(word.id);
  const learnedToday = words.filter((word) => {
    const first = firstReview(word);
    return first && localDateKey(new Date(first)) === today;
  }).length;
  const hasReviewed = (word: VocabularyWord) =>
    Boolean(
      word.memory ||
      firstReview(word) ||
      word.repetitions ||
      word.interval ||
      word.ease < 2.5,
    );
  const isRelearning = (word: VocabularyWord) => {
    const latest = latestByWord.get(word.id);
    return (
      latest?.rating === "again" ||
      word.memory?.state === 1 ||
      word.memory?.state === 3 ||
      (!latest && !word.memory && word.repetitions === 0 && word.ease < 2.5)
    );
  };
  const scheduled = words.filter(hasReviewed);
  const due = dueWords(words, now);
  const older = due.filter(hasReviewed);
  const relearning = older.filter(isRelearning);
  const review = [
    ...relearning,
    ...older.filter((word) => !isRelearning(word)),
  ];
  const remainingNew = Math.max(0, Math.floor(dailyGoal) - learnedToday);
  const newWords = due
    .filter((word) => !hasReviewed(word))
    .slice(0, remainingNew);
  const nextRelearning = words
    .filter(
      (word) => isRelearning(word) && Date.parse(word.dueAt) > now.getTime(),
    )
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))[0]?.dueAt;
  return {
    review,
    relearning,
    newWords,
    learnedToday,
    nextRelearning,
    scheduled,
  };
}

export function createStudySession(
  mode: RecallMode,
  words: VocabularyWord[],
): StudySession {
  const recall = words.map(({ id }) => ({
    wordId: id,
    kind: "recall" as const,
  }));
  const exposure =
    mode === "learn"
      ? words.map(({ id }) => ({ wordId: id, kind: "study" as const }))
      : [];
  return {
    steps: [...exposure, ...recall],
    cursor: 0,
    revealed: false,
    ratings: {},
  };
}

export function advanceStudy(
  session: StudySession,
  cursor: number,
): StudySession {
  if (session.cursor !== cursor || session.steps[cursor]?.kind !== "study")
    return session;
  return { ...session, cursor: cursor + 1 };
}

export function revealStudy(
  session: StudySession,
  cursor: number,
): StudySession {
  if (
    session.cursor !== cursor ||
    session.steps[cursor]?.kind !== "recall" ||
    session.revealed
  )
    return session;
  return { ...session, revealed: true };
}

export function gradeStudy(
  session: StudySession,
  cursor: number,
  rating: ReviewRating,
): StudySession {
  const step = session.steps[cursor];
  if (session.cursor !== cursor || step?.kind !== "recall" || !session.revealed)
    return session;
  return {
    ...session,
    cursor: cursor + 1,
    revealed: false,
    ratings: { ...session.ratings, [step.wordId]: rating },
  };
}

export function undoStudy(
  session: StudySession,
): { session: StudySession; entry: StudyUndoEntry } | null {
  if (session.spelling || !session.undo?.length) return null;
  const entry = session.undo[session.undo.length - 1];
  if (entry.cursor >= session.cursor) return null;
  const ratings = { ...session.ratings };
  if (entry.previousRating) ratings[entry.word.id] = entry.previousRating;
  else delete ratings[entry.word.id];
  return {
    entry,
    session: {
      ...session,
      cursor: entry.cursor,
      revealed: true,
      ratings,
      undo: session.undo.slice(0, -1),
    },
  };
}

export function startSpelling(ids: string[]): SpellingSession {
  return {
    queue: [...new Set(ids)],
    mastered: [],
    deferred: [],
    correcting: false,
    feedback: null,
    turn: 0,
  };
}

const normalizedSpelling = (text: string) =>
  text.trim().normalize("NFC").toLowerCase().replace(/’/g, "'");

export function submitSpelling(
  spelling: SpellingSession,
  wordId: string,
  expected: string,
  input: string,
): SpellingSession {
  if (spelling.queue[0] !== wordId || spelling.feedback || !input.trim())
    return spelling;
  const status =
    normalizedSpelling(input) !== normalizedSpelling(expected)
      ? "wrong"
      : spelling.correcting
        ? "corrected"
        : "independent";
  return {
    ...spelling,
    feedback: { status, input: input.trim() },
    turn: spelling.turn + 1,
  };
}

export function advanceSpelling(
  spelling: SpellingSession,
  wordId: string,
): SpellingSession {
  const status = spelling.feedback?.status;
  if (spelling.queue[0] !== wordId || !status) return spelling;
  const next = { ...spelling, feedback: null, turn: spelling.turn + 1 };
  if (status === "wrong") return { ...next, correcting: true };
  const remaining = spelling.queue.slice(1);
  return {
    ...next,
    correcting: false,
    queue:
      status === "corrected" && remaining.length
        ? [...remaining, wordId]
        : remaining,
    mastered:
      status === "independent"
        ? [...spelling.mastered, wordId]
        : spelling.mastered,
    deferred:
      status === "corrected" && !remaining.length
        ? [...spelling.deferred, wordId]
        : spelling.deferred,
  };
}

export function spellingDifference(expected: string, input: string) {
  const target = Array.from(normalizedSpelling(expected));
  const entered = Array.from(normalizedSpelling(input));
  let prefix = 0;
  while (prefix < target.length && target[prefix] === entered[prefix]) prefix++;
  let end = target.length;
  let inputEnd = entered.length;
  while (
    end > prefix &&
    inputEnd > prefix &&
    target[end - 1] === entered[inputEnd - 1]
  ) {
    end--;
    inputEnd--;
  }
  return {
    before: target.slice(0, prefix).join(""),
    change: target.slice(prefix, end).join(""),
    after: target.slice(end).join(""),
    extra: entered.slice(prefix, inputEnd).join(""),
  };
}

export function canSpell(word: VocabularyWord): boolean {
  return (
    Boolean(word.meaning.trim()) &&
    (!word.language || word.language === "en") &&
    word.word.length <= 120 &&
    /^\p{Script=Latin}[\p{Script=Latin}\p{M} '\u2019-]*$/u.test(word.word)
  );
}

export function removeFromStudy(
  session: StudySession,
  id: string,
): StudySession {
  const steps = session.steps.filter((step) => step.wordId !== id);
  const cursor = session.steps
    .slice(0, session.cursor)
    .filter((step) => step.wordId !== id).length;
  const ratings = { ...session.ratings };
  delete ratings[id];
  const spelling = session.spelling;
  const undo = session.undo
    ?.filter((entry) => entry.word.id !== id)
    .map((entry) => ({
      ...entry,
      cursor: session.steps
        .slice(0, entry.cursor)
        .filter((step) => step.wordId !== id).length,
    }));
  return {
    ...session,
    steps,
    cursor,
    ratings,
    ...(undo ? { undo } : {}),
    revealed: session.steps[session.cursor]?.wordId !== id && session.revealed,
    spelling: spelling && {
      ...spelling,
      queue: spelling.queue.filter((wordId) => wordId !== id),
      mastered: spelling.mastered.filter((wordId) => wordId !== id),
      deferred: spelling.deferred.filter((wordId) => wordId !== id),
      ...(spelling.queue[0] === id
        ? { feedback: null, correcting: false, turn: spelling.turn + 1 }
        : {}),
    },
  };
}

export function latestRetainedWord(
  words: VocabularyWord[],
  reviews: ReviewRecord[],
) {
  const byId = new Map(words.map((word) => [word.id, word]));
  const previous = new Map<string, number>();
  let retained: { word: VocabularyWord; days: number } | undefined;
  for (const record of reviews) {
    const word = byId.get(record.wordId);
    const at = Date.parse(record.at);
    if (!word || !(at >= Date.parse(word.createdAt))) continue;
    const last = previous.get(record.wordId);
    previous.set(record.wordId, at);
    if (last === undefined || record.rating === "again") continue;
    const days = Math.floor((at - last) / 86_400_000);
    if (days >= 1) retained = { word, days };
  }
  return retained;
}
