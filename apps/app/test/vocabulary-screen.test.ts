import React from "react";
import { beforeEach, expect, it } from "vitest";
import { draw, press, resetUI, ui } from "./helpers/learning-ui";
import { useAppStore } from "../src/state/app-store";
import { VocabularyScreen } from "../src/features/vocabulary/VocabularyScreen";
const render = () => draw(React.createElement(VocabularyScreen));
beforeEach(() => {
  resetUI();
  useAppStore.setState(
    { ...useAppStore.getInitialState(), words: [], reviews: [] },
    true,
  );
});
it("distinguishes an empty library and routes its action to the Bible", () => {
  expect(render()).toContain("还没有收藏单词");
  press("去读经");
  expect(ui.push).toHaveBeenCalledWith("/bible");
});
it("clears only search when a saved library has no matches", () => {
  useAppStore.getState().addWord("family", "家庭", "", "");
  render();
  ui.inputs[0].onChangeText("zzzzzz");
  expect(render()).toContain("没有匹配的单词");
  press("清除搜索");
  expect(render()).toContain("family");
  expect(ui.push).not.toHaveBeenCalled();
});
it.each(["待回顾", "未学习", "已熟悉"])(
  "offers all words for an empty %s filter",
  (filter) => {
    useAppStore.getState().addWord("family", "家庭", "", "");
    useAppStore.setState({
      words: useAppStore.getState().words.map((w) => ({
        ...w,
        repetitions: 1,
        dueAt: "2099-01-01T00:00:00Z",
      })),
    });
    render();
    press(filter);
    expect(render()).toContain(
      filter === "待回顾"
        ? "今天没有待回顾单词"
        : filter === "未学习"
          ? "没有未学习的单词"
          : "还没有已熟悉的单词",
    );
    press("查看全部");
    expect(render()).toContain("family");
  },
);

it("offers one-tap quick lookup when search has no exact saved word", () => {
  useAppStore.getState().addWord("family", "家庭", "", "");
  render();
  ui.inputs[0].onChangeText("grace");
  expect(render()).toContain("查询并添加「grace」");
  press("查询并添加 grace");
  render();
  expect(ui.dialogs.find((d) => d.visible)?.title).toBe("grace");
});

it("supports self-test veil mode with per-word peeking", () => {
  useAppStore.getState().addWord("family", "家庭", "John 1:1", "", "我的笔记");
  expect(render()).toContain("家庭");
  press("隐藏释义默背");
  const veiled = render();
  expect(veiled).not.toContain("家庭");
  expect(veiled).not.toContain("我的笔记");
  expect(veiled).toContain("轻点查看释义");
  press("查看 family 释义");
  expect(render()).toContain("家庭");
  press("显示释义");
  expect(render()).toContain("家庭");
});

it("cycles sort order between recent, due, and alphabetical", () => {
  useAppStore.getState().addWord("zebra", "斑马", "", "");
  useAppStore.getState().addWord("apple", "苹果", "", "");
  expect(render()).toContain("最近");
  press("切换排序");
  expect(render()).toContain("复习");
  press("切换排序");
  const az = render();
  expect(az).toContain("A–Z");
  expect(az.indexOf("apple")).toBeLessThan(az.indexOf("zebra"));
});

it("explains missing source narration for saved sentence playback from word details", async () => {
  ui.chapterRecording = {
    path: "/chapter.mp3",
    duration: 20,
    segments: [],
    alignmentStatus: "partial",
    missingVerses: [{ verse: 2, reason: "not-narrated-in-source" }],
  };
  const { bibleRepository } = await import("../src/data/bible-repository");
  const sentence = bibleRepository
    .getChapter("john", 1)
    .find((verse) => verse.number === 2)!.en;
  useAppStore.getState().addWord("beginning", "起初", "John 1:2", sentence);
  render();
  press("beginning");
  render();
  press("聆听 beginning 所在经句");
  expect(useAppStore.getState().toast).toContain("原录音未朗读本节");
});
