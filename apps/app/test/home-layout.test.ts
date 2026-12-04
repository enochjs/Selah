import React, { type PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import type { AudioTrack } from "../src/domain/models";

const harness = vi.hoisted(() => ({
  tracks: [] as AudioTrack[],
  current: undefined as AudioTrack | undefined,
  playing: false,
  playQueue: vi.fn(),
  actions: [] as { label?: string; onPress: () => void }[],
  words: [] as {
    id: string;
    word: string;
    meaning: string;
    reference: string;
    context: string;
    createdAt: string;
    dueAt: string;
    repetitions: number;
    interval: number;
    ease: number;
  }[],
  showHomeVocabulary: true,
}));
vi.mock("react-native", () => ({
  View: ({ children }: PropsWithChildren) =>
    React.createElement("div", null, children),
  Image: () => null,
  StyleSheet: { absoluteFill: {} },
  ImageBackground: ({ children }: PropsWithChildren) =>
    React.createElement("div", null, children),
  ScrollView: ({ children }: PropsWithChildren) =>
    React.createElement("div", null, children),
  ActivityIndicator: () => null,
  Pressable: ({
    children,
    accessibilityLabel,
    onPress,
  }: PropsWithChildren<{
    accessibilityLabel?: string;
    onPress: () => void;
  }>) => {
    harness.actions.push({ label: accessibilityLabel, onPress });
    return React.createElement(
      "button",
      { "aria-label": accessibilityLabel },
      children,
    );
  },
  useWindowDimensions: () => ({ width: 1000 }),
}));
vi.mock("lucide-react-native", () =>
  Object.fromEntries(
    [
      "ArrowUpRight",
      "ArrowRight",
      "Sprout",
      "Play",
      "Quote",
      "Leaf",
      "BookOpen",
      "BookMarked",
      "ChevronRight",
      "Bookmark",
      "Pause",
      "Plus",
      "Music2",
      "Headphones",
      "Trash2",
      "Download",
    ].map((name) => [name, () => null]),
  ),
);
vi.mock("react-native-svg", () => ({
  default: () => null,
  Circle: () => null,
}));
vi.mock("expo-linear-gradient", () => ({
  LinearGradient: ({ children }: PropsWithChildren) =>
    React.createElement("div", null, children),
}));
vi.mock("expo-document-picker", () => ({ getDocumentAsync: vi.fn() }));
vi.mock("../src/features/audio/media-storage", () => ({
  audioUri: vi.fn(),
  saveAudio: vi.fn(),
  deleteAudio: vi.fn(),
}));
vi.mock("expo-router", () => ({ router: { push: vi.fn() } }));
vi.mock("../src/shared/theme", () => ({
  typeScale: { caption: 12, label: 13, body: 14 },
  colors: {},
  fonts: {},
  images: { morning: 1 },
}));
vi.mock("../src/shared/ui", () => {
  const Wrap = ({ children }: PropsWithChildren) =>
    React.createElement("div", null, children);
  return {
    Txt: Wrap,
    Panel: Wrap,
    Eyebrow: Wrap,
    Pill: Wrap,
    Dialog: () => null,
    Button: ({
      children,
      disabled,
      label,
    }: PropsWithChildren<{ disabled?: boolean; label?: string }>) =>
      React.createElement(
        "button",
        { disabled, "aria-label": label },
        children,
      ),
    IconButton: ({
      label,
      onPress,
    }: {
      label: string;
      onPress: () => void;
    }) => {
      harness.actions.push({ label, onPress });
      return React.createElement("button", { "aria-label": label });
    },
  };
});
vi.mock("../src/shared/i18n", () => ({
  useI18n: () => ({ bi: (zh: string) => zh, locale: "zh" }),
}));
vi.mock("../src/state/app-store", () => ({
  useAppStore: (select: (state: unknown) => unknown) =>
    select({
      words: harness.words,
      reviews: [],
      bookmarks: [],
      dailyGoal: 5,
      showHomeVocabulary: harness.showHomeVocabulary,
      readingPosition: { bookId: "john", chapter: 8, verse: 12 },
      songs: [
        {
          id: "local-song",
          title: "我的诗歌",
          uri: "local",
          addedAt: "2026-10-25",
        },
      ],
      primaryLocale: "en",
      notify: vi.fn(),
    }),
}));
vi.mock("../src/features/audio/AudioProvider", () => ({
  useAudio: () => ({
    playQueue: harness.playQueue,
    track: harness.current,
    playing: harness.playing,
  }),
}));
vi.mock("../src/features/audio/catalog", () => ({
  hymns: () => harness.tracks,
  chapterTracks: () => [],
}));
vi.mock("../src/data/bible-repository", () => ({
  audioChapters: [],
  bibleRepository: {
    getBook: () => ({ zh: "约翰福音", en: "John" }),
    getChapter: () => [{ number: 12, zh: "完整正文", en: "Full verse" }],
  },
}));
import { HomeScreen } from "../src/features/home/HomeScreen";
vi.mock("../src/features/home/FeaturedVerseCard", () => ({
  FeaturedVerseCard: () => React.createElement("div", null, "每日经文"),
}));
vi.mock("../src/shared/useNow", () => ({
  useNow: () => new Date("2026-11-02T12:00:00"),
}));
vi.mock("../src/features/home/HomeHighlights", () => ({
  HomeWorship: () => React.createElement("div", null, "此刻的赞美"),
}));

const sampleWord = {
  id: "grace",
  word: "grace",
  meaning: "恩典",
  reference: "John 1:16",
  context: "Out of his fullness we have all received grace.",
  createdAt: "2026-11-01T08:00:00.000Z",
  dueAt: "2026-11-01T08:00:00.000Z",
  repetitions: 0,
  interval: 0,
  ease: 2.5,
};

beforeEach(() => {
  harness.actions = [];
  harness.words = [];
  harness.showHomeVocabulary = true;
});

it("keeps Home focused on daily Scripture, reading and worship when no words are saved yet", () => {
  const html = renderToStaticMarkup(React.createElement(HomeScreen));
  expect(html.indexOf("从这里继续")).toBeGreaterThan(-1);
  expect(html.indexOf("每日经文")).toBeLessThan(html.indexOf("从这里继续"));
  expect(html.indexOf("从这里继续")).toBeLessThan(html.indexOf("此刻的赞美"));
  expect(html).not.toContain("今日记忆");
  expect(html).not.toContain("情境英语");
  expect(html).not.toContain("静下来，听见恩典。");
  expect(html).toContain("8:12");
});

it("places the Bible directory before the resume action after daily Scripture", () => {
  const html = renderToStaticMarkup(React.createElement(HomeScreen));
  const directory = html.indexOf('aria-label="圣经目录"');
  expect(directory).toBeGreaterThan(html.indexOf("每日经文"));
  expect(directory).toBeLessThan(html.indexOf("从这里继续"));
  expect(html).not.toContain("你的安静时光");
  expect(html).not.toContain("在话语中，安静片刻。");
});

it("shows vocabulary between reading and worship once the user saves a word", async () => {
  harness.words = [sampleWord];
  const html = renderToStaticMarkup(React.createElement(HomeScreen));
  const worship = html.indexOf("此刻的赞美");
  expect(html.indexOf("从这里继续")).toBeLessThan(html.indexOf("今日记忆"));
  expect(worship).toBeGreaterThan(html.indexOf('aria-label="圣经目录"'));
  expect(worship).toBeGreaterThan(html.indexOf("今日记忆"));
  expect(html).toContain("我的词汇");
  expect(html).toContain("到期 0 · 新词 1 · 收藏 1");
  expect(html.match(/今日记忆/g)).toHaveLength(1);
  const entry = harness.actions.find((action) => action.label === "我的词汇");
  expect(entry).toBeDefined();
  entry!.onPress();
  const { router } = await import("expo-router");
  expect(router.push).toHaveBeenCalledWith("/review");
});

it("hides vocabulary on Home when the user disables the Home vocabulary preference", () => {
  harness.words = [sampleWord];
  harness.showHomeVocabulary = false;
  const html = renderToStaticMarkup(React.createElement(HomeScreen));
  expect(html).not.toContain("今日记忆");
  expect(html).toContain("此刻的赞美");
});
