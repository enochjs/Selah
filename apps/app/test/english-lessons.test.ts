import { expect, it } from "vitest";
import {
  beijingLessonDate,
  lessonCheckpoint,
  lessonFullscreenOrientation,
  lessonNavigation,
  resumeLessonAt,
  selectAvailableLessons,
  validLessonSegments,
} from "../src/domain/english-lessons";

it("uses the video dimensions to select the fullscreen orientation", () => {
  expect(lessonFullscreenOrientation({ width: 1920, height: 1080 })).toBe(
    "landscape",
  );
  expect(lessonFullscreenOrientation({ width: 1080, height: 1920 })).toBe(
    "portraitUp",
  );
  expect(lessonFullscreenOrientation({ width: 1080, height: 1080 })).toBe(
    "portraitUp",
  );
  expect(lessonFullscreenOrientation(undefined)).toBe("landscape");
  expect(lessonFullscreenOrientation({ width: 0, height: 1080 })).toBe(
    "landscape",
  );
});

it("picks lessons by the Beijing date and sorts the latest available course first", () => {
  const today = beijingLessonDate(new Date("2026-11-22T16:01:00Z"));
  const lessons = selectAvailableLessons(
    [{ date: "2026-11-22" }, { date: "2026-11-24" }, { date: "2026-11-23" }],
    today,
  );
  expect(today).toBe("2026-11-23");
  expect(lessons.map(({ date }) => date)).toEqual(["2026-11-23", "2026-11-22"]);
});

it("restores progress for the same video and starts a replacement from the beginning", () => {
  const progress = lessonCheckpoint(undefined, "original", 133.9, 245, false);
  expect(progress).toEqual({
    revision: "original",
    time: 133,
    completed: false,
  });
  expect(resumeLessonAt(progress, "original", 245)).toBe(133);
  expect(resumeLessonAt(progress, "new-edit", 245)).toBe(0);
});

it("keeps a completed lesson completed when a learner repeats a section", () => {
  const finished = lessonCheckpoint(undefined, "original", 245, 245, true);
  const replay = lessonCheckpoint(finished, "original", 49, 245, false);
  expect(replay.completed).toBe(true);
  expect(resumeLessonAt(finished, "original", 245)).toBe(0);
  expect(resumeLessonAt(replay, "original", 245)).toBe(49);
});

const chapters = [0, 49, 85, 132].map((start) => ({ start }));
const segments = [0, 49, 53, 63, 74, 85, 90, 104, 118, 132, 139, 147, 155];
const guidedLesson = { chapters, segments, duration: 180 };

it("advances by sentence during shadowing and retelling", () => {
  expect(lessonNavigation(guidedLesson, 60)).toEqual({
    chapterIndex: 1,
    repeatStart: 53,
    nextStart: 63,
  });
  expect(lessonNavigation(guidedLesson, 73).nextStart).toBe(74);
  expect(lessonNavigation(guidedLesson, 83).nextStart).toBe(85);
  expect(lessonNavigation(guidedLesson, 102)).toEqual({
    chapterIndex: 2,
    repeatStart: 90,
    nextStart: 104,
  });
  expect(lessonNavigation(guidedLesson, 117).nextStart).toBe(118);
  expect(lessonNavigation(guidedLesson, 131.8).nextStart).toBe(132);
});

it("advances through extension exercises and stops at the last one", () => {
  expect(lessonNavigation(guidedLesson, 145).nextStart).toBe(147);
  expect(lessonNavigation(guidedLesson, 180)).toEqual({
    chapterIndex: 3,
    repeatStart: 155,
    nextStart: null,
  });
});

it("uses the chapter start when a legacy lesson has no segments", () => {
  expect(lessonNavigation({ chapters }, 60)).toEqual({
    chapterIndex: 1,
    repeatStart: 49,
    nextStart: 85,
  });
});

it("rejects segment timelines that miss chapters or exceed the video", () => {
  expect(validLessonSegments(segments, chapters, 180)).toBe(true);
  for (const starts of [
    [0, 54, 85, 132],
    [0, 49, 85, 132, 180],
    [0, 49, 85, 85, 132],
    [0, 49, 85, 132, NaN],
  ]) {
    expect(validLessonSegments(starts, chapters, 180)).toBe(false);
  }
});
