import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { draw, press, resetUI, ui } from "./helpers/learning-ui";
import { useAppStore } from "../src/state/app-store";
import { ReviewScreen } from "../src/features/review/ReviewScreen";

const render = () => draw(React.createElement(ReviewScreen));
const state = () => useAppStore.getState();
const wordAt = () =>
  state().studySessions.review?.steps[state().studySessions.review!.cursor]
    ?.wordId;
const choose = (label: string) => {
  render();
  press(label);
};

beforeEach(() => {
  resetUI();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-10-25T12:00:00Z"));
  useAppStore.setState(
    { ...useAppStore.getInitialState(), words: [], reviews: [] },
    true,
  );
  for (const word of ["family", "grace"])
    state().addWord(word, "收藏的释义", "Exodus 1:1", "A long saved sentence");
});
afterEach(() => vi.useRealTimers());

function markDue() {
  useAppStore.setState({
    words: state().words.map((word) => ({ ...word, repetitions: 2 })),
  });
}

it.each([
  ["zh", "到期复习", "复习到期词", "学新词"],
  ["en", "Due for review", "Review due words", "Learn new words"],
])(
  "separates old reviews and new study in %s",
  (locale, due, reviewButton, learnButton) => {
    ui.locale = locale;
    useAppStore.setState({
      words: state().words.map((word, index) =>
        index === 0 ? { ...word, repetitions: 2 } : word,
      ),
    });
    expect(render()).toContain(due);
    expect(ui.actions.some(({ label }) => label === reviewButton)).toBe(true);
    expect(ui.actions.some(({ label }) => label === learnButton)).toBe(true);
  },
);

it("shows the saved definition before the passage and keeps grades outside the narrow scroller", () => {
  ui.width = 320;
  ui.height = 568;
  markDue();
  choose("复习到期词");
  expect(render()).toContain('data-pronunciation="full"');
  press("揭晓释义");
  const html = render();
  expect(html).toContain('data-pronunciation="compact"');
  expect(html.indexOf("收藏的释义")).toBeLessThan(
    html.indexOf("A long saved sentence"),
  );
  expect(ui.scrolls.every((s) => !s.includes("10 分钟后"))).toBe(true);
});

it.each(["忘记了", "勉强想起", "记得", "很轻松"] as const)(
  "rates %s once and advances",
  (rating) => {
    markDue();
    choose("复习到期词");
    const id = wordAt();
    expect(render()).not.toContain("收藏的释义");
    expect(ui.actions.some((a) => a.label === rating)).toBe(false);
    choose("揭晓释义");
    render();
    press(rating);
    press(rating);
    expect(state().reviews).toMatchObject([
      {
        wordId: id,
        rating: {
          忘记了: "again",
          勉强想起: "hard",
          记得: "good",
          很轻松: "easy",
        }[rating],
      },
    ]);
    expect(wordAt()).not.toBe(id);
    expect(render()).not.toContain("收藏的释义");
  },
);

it("resumes a revealed card after leaving and rehydrating without recording a grade", () => {
  markDue();
  choose("复习到期词");
  const id = wordAt();
  choose("揭晓释义");
  choose("返回今日记忆");
  expect(state().reviews).toHaveLength(0);
  const options = useAppStore.persist.getOptions();
  const stored = JSON.parse(JSON.stringify(options.partialize!(state())));
  useAppStore.setState(
    options.merge!(stored, useAppStore.getInitialState()),
    true,
  );
  choose("继续复习");
  expect(wordAt()).toBe(id);
  expect(render()).toContain("收藏的释义");
  expect(state().reviews).toHaveLength(0);
});

it("shows initial exposures, then tests recall, then offers all or only missed spellings", () => {
  choose("学新词");
  expect(render()).toContain("认识新词");
  expect(render()).toContain("收藏的释义");
  choose("继续");
  choose("继续");
  expect(render()).toContain("回忆新词");
  expect(render()).not.toContain("收藏的释义");
  choose("揭晓释义");
  choose("忘记了");
  choose("揭晓释义");
  choose("记得");
  expect(render()).toContain("想起 1 词 · 忘记 1 词");
  expect(ui.actions.map(({ label }) => label)).toContain("拼全部 · 2 词");
  press("拼本轮错词 · 1 词");
  ui.cells = [];
  render();
  const input = ui.inputs.find(
    (item) => item.accessibilityLabel === "输入英文单词",
  )!;
  expect(input).toBeDefined();
  input.onChangeText("wrong");
  choose("核对拼写");
  expect(render()).toContain("你的答案");
  expect(state().spellingAttempts).toMatchObject([{ status: "wrong" }]);
  expect(state().reviews).toHaveLength(2);
  choose("稍后");
  expect(state().studySessions.learn).toBeNull();
  expect(state().pendingSpellingIds).toHaveLength(1);
  expect(render()).toContain("重练拼写 · 1 词");
});

it("reveals on card tap, orders ratings monotonically, and undoes the last rating", () => {
  markDue();
  choose("复习到期词");
  const firstId = wordAt()!;
  const beforeWord = state().words.find((w) => w.id === firstId)!;
  choose("点击卡片揭晓释义");
  const revealed = render();
  expect(revealed).toContain("收藏的释义");
  expect(revealed.indexOf("忘记了")).toBeLessThan(revealed.indexOf("勉强想起"));
  expect(revealed.indexOf("勉强想起")).toBeLessThan(revealed.indexOf("记得"));
  expect(revealed.indexOf("记得")).toBeLessThan(revealed.indexOf("很轻松"));

  choose("很轻松");
  expect(wordAt()).not.toBe(firstId);
  expect(state().reviews).toHaveLength(1);

  choose("撤销上一词");
  expect(wordAt()).toBe(firstId);
  expect(state().reviews).toHaveLength(0);
  expect(state().words.find((w) => w.id === firstId)).toEqual(beforeWord);
  expect(render()).toContain("收藏的释义");

  // Rate both words to reach recap, then undo the final rating from recap.
  choose("记得");
  choose("揭晓释义");
  choose("忘记了");
  expect(render()).toContain("本轮回忆完成");
  choose("撤销上一词");
  expect(render()).toContain("复习到期词");
  expect(state().reviews).toHaveLength(1);
});
