import React, { type PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import type { FlatListProps } from "react-native";
import type { HymnReference } from "../src/domain/music-library";
import type { AudioTrack } from "../src/domain/models";
vi.mock("../src/features/downloads/OfflineAudioProvider", () => ({
  useOfflineAudio: () => ({ state: { chapters: {}, wifiOnly: true } }),
  useOfflineAudioCatalog: () => ({ state: { chapters: {}, wifiOnly: true } }),
}));
vi.mock("../src/features/audio/HymnNowPlaying", () => ({
  HymnNowPlaying: () => null,
}));
vi.mock("../src/features/audio/NowPlayingButton", () => ({
  NowPlayingButton: () => null,
}));

const harness = vi.hoisted(() => ({
  tracks: [] as AudioTrack[],
  status: "ready" as "ready" | "loading" | "offline",
  playQueue: vi.fn(),
  toggle: vi.fn(),
  playing: false,
  current: null as AudioTrack | null,
  actions: [] as { label?: string; onPress: () => void }[],
}));
vi.mock("react-native", () => ({
  View: ({ children }: PropsWithChildren) =>
    React.createElement("div", null, children),
  Image: () => null,
  ImageBackground: ({ children }: PropsWithChildren) =>
    React.createElement("div", null, children),
  ScrollView: ({ children }: PropsWithChildren) =>
    React.createElement("div", null, children),
  FlatList: ({
    ListHeaderComponent,
    ListFooterComponent,
  }: FlatListProps<HymnReference>) =>
    React.createElement(
      "div",
      null,
      React.isValidElement(ListHeaderComponent) ? ListHeaderComponent : null,
      React.isValidElement(ListFooterComponent) ? ListFooterComponent : null,
    ),
  ActivityIndicator: () => null,
  TextInput: () => null,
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
      "ChevronRight",
      "Clock",
      "Search",
      "ChevronDown",
      "ListMusic",
      "Sprout",
      "Play",
      "Quote",
      "Bookmark",
      "Pause",
      "Plus",
      "Music2",
      "Headphones",
      "Trash2",
      "Download",
      "Heart",
      "Cloud",
      "BookOpen",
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
    inputStyle: () => ({}),
    Button: ({
      children,
      disabled,
    }: PropsWithChildren<{ disabled?: boolean }>) =>
      React.createElement("button", { disabled }, children),
    IconButton: () => null,
  };
});
vi.mock("../src/shared/i18n", () => ({
  useI18n: () => ({ bi: (zh: string) => zh, locale: "zh" }),
}));
vi.mock("../src/state/app-store", () => ({
  useAppStore: (select: (state: unknown) => unknown) =>
    select({
      words: [],
      reviews: [],
      bookmarks: [],
      dailyGoal: 5,
      songs: [],
      favoriteHymns: [],
      recentHymns: [],
      musicPlaylists: [],
      primaryLocale: "en",
      notify: vi.fn(),
    }),
}));
vi.mock("../src/features/audio/AudioProvider", () => ({
  useAudio: () => ({
    playQueue: harness.playQueue,
    toggle: harness.toggle,
    playing: harness.playing,
    track: harness.current,
  }),
}));
vi.mock("../src/features/audio/catalog", () => ({
  hymns: () => harness.tracks,
  chapterTracks: () => [],
}));
vi.mock("../src/features/audio/useHymns", () => ({
  useHymns: () => harness.tracks,
  useHymnCatalog: () => ({
    tracks: harness.tracks,
    status: harness.status,
    refresh: vi.fn(),
  }),
}));
vi.mock("../src/features/audio/useCloudPlaylists", () => ({
  useCloudPlaylists: () => ({ items: [], status: "ready", refresh: vi.fn() }),
}));
vi.mock("../src/data/bible-repository", () => ({
  audioChapters: [],
  bibleRepository: {
    getBook: () => ({ zh: "约翰福音", en: "John" }),
    getChapter: () => [],
  },
}));
import { MusicScreen } from "../src/features/audio/MusicScreen";
import { HomeWorship } from "../src/features/home/HomeHighlights";

beforeEach(() => {
  harness.status = "ready";
  harness.actions = [];
  harness.playQueue.mockClear();
  harness.toggle.mockClear();
  harness.current = null;
  harness.playing = false;
});
it("shows and plays the first enabled hymn using its current title and description", () => {
  harness.tracks = [
    {
      id: "be-thou-my-vision",
      title: "成为我异象（钢琴）",
      subtitle: "更新后的介绍",
      kind: "hymn",
      source: 1,
      artwork: 2,
    },
  ];
  const html = renderToStaticMarkup(React.createElement(HomeWorship));
  expect(html).toContain("成为我异象（钢琴）");
  expect(html).toContain("更新后的介绍");
  expect(html).not.toContain("奇异恩典");
  const action = harness.actions.find(
    (action) => action.label === "播放成为我异象（钢琴）",
  );
  expect(action).toBeDefined();
  action!.onPress();
  expect(harness.playQueue).toHaveBeenCalledWith(
    harness.tracks,
    0,
    undefined,
    undefined,
    { kind: "catalog" },
  );
});
it("reflects playback of the featured song and pauses it from the home card", () => {
  const song: AudioTrack = {
    id: "featured",
    title: "诗歌",
    subtitle: "演唱者",
    kind: "hymn",
    source: 1,
    artwork: 2,
  };
  harness.tracks = [song];
  harness.current = song;
  harness.playing = true;
  renderToStaticMarkup(React.createElement(HomeWorship));
  const action = harness.actions.find(({ label }) => label === "暂停诗歌");
  expect(action).toBeDefined();
  action!.onPress();
  expect(harness.toggle).toHaveBeenCalledOnce();
  expect(harness.playQueue).not.toHaveBeenCalled();
});
it("shows an empty state without a hymn play action when all hymns are disabled", () => {
  harness.tracks = [];
  const html = renderToStaticMarkup(React.createElement(HomeWorship));
  expect(html).toContain("暂无可用的平台诗歌");
  expect(
    harness.actions.some((action) => action.label?.startsWith("播放")),
  ).toBe(false);
});

it("offers the playlist directory without an unavailable playback action", () => {
  harness.tracks = [];
  const html = renderToStaticMarkup(React.createElement(MusicScreen));
  expect(html).toContain("平台歌单");
  expect(html).not.toMatch(/<button[^>]*>暂无可用的平台诗歌<\/button>/);
});

it("keeps the playlist directory available while the song catalog is pending", () => {
  harness.tracks = [];
  harness.status = "loading";
  const html = renderToStaticMarkup(React.createElement(MusicScreen));
  expect(html).toContain("平台歌单");
  expect(html).not.toContain("暂无可用的平台诗歌");
});
