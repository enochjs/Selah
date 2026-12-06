import React, { type PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import type { CloudPlaylist, MusicPlaylist } from "../src/domain/music-library";

const shellMock = vi.hoisted(() => ({
  pathname: "/bible",
  width: 393,
  navigate: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  actions: [] as { label: string; onPress: () => void }[],
}));

vi.mock("react-native", () => ({
  View: ({ children }: PropsWithChildren) =>
    React.createElement("div", null, children),
  Pressable: ({
    children,
    accessibilityLabel,
    onPress,
  }: PropsWithChildren<{ accessibilityLabel?: string; onPress?: () => void }>) => {
    if (accessibilityLabel && onPress) {
      shellMock.actions.push({ label: accessibilityLabel, onPress });
    }
    return React.createElement("button", { "aria-label": accessibilityLabel }, children);
  },
  useWindowDimensions: () => ({ width: shellMock.width, height: 852 }),
}));

vi.mock("react-native-safe-area-context", () => ({
  SafeAreaView: ({ children }: PropsWithChildren) =>
    React.createElement("div", null, children),
}));

vi.mock("expo-router", () => ({
  Tabs: Object.assign(
    ({ children }: PropsWithChildren) => React.createElement("div", null, children),
    { Screen: () => null },
  ),
  usePathname: () => shellMock.pathname,
  router: {
    navigate: shellMock.navigate,
    push: shellMock.push,
    replace: shellMock.replace,
    back: shellMock.back,
    canGoBack: () => true,
  },
}));

vi.mock("lucide-react-native", () =>
  Object.fromEntries(
    [
      "ArrowLeft",
      "BookOpen",
      "House",
      "Headphones",
      "UserRound",
      "Search",
      "Sprout",
      "ChevronRight",
      "X",
    ].map((name) => [name, () => null]),
  ),
);

vi.mock("../src/shared/Brand", () => ({ Brand: () => null }));
vi.mock("../src/shared/theme", () => ({
  colors: {},
  fonts: {},
  typeScale: { caption: 12, label: 13 },
}));
vi.mock("../src/shared/theme-context", () => ({
  useTheme: () => ({ colors: {} }),
}));
vi.mock("../src/shared/ui", () => ({
  Txt: ({ children }: PropsWithChildren) =>
    React.createElement("span", null, children),
  IconButton: () => null,
  Eyebrow: ({ children }: PropsWithChildren) =>
    React.createElement("small", null, children),
}));
vi.mock("../src/shared/i18n", () => ({
  useI18n: () => ({ bi: (zh: string) => zh, locale: "zh" }),
}));
vi.mock("../src/state/app-store", () => ({
  useAppStore: Object.assign(
    (select: (s: Record<string, unknown>) => unknown) =>
      select({
        words: [],
        reviews: [],
        toast: null,
        toastAction: null,
        activeStudyMode: null,
        readerChromeHidden: false,
        setReaderChromeHidden: vi.fn(),
        notify: vi.fn(),
        musicPlaylists: [],
      }),
    { getState: () => ({ setChapter: vi.fn() }) },
  ),
}));
vi.mock("../src/features/audio/PlayerBar", () => ({ PlayerBar: () => null }));
vi.mock("../src/features/audio/NowPlayingButton", () => ({
  NowPlayingButton: () => null,
}));
vi.mock("../src/features/reader/ScriptureSearchDialog", () => ({
  ScriptureSearchDialog: () => null,
}));
vi.mock("../src/features/reader/SavedVersesDialog", () => ({
  SavedVersesDialog: () => null,
}));
vi.mock("../src/features/vocabulary/VocabularyTabs", () => ({
  VocabularyTabs: () => null,
}));
vi.mock("../src/features/updates/UpdateReminder", () => ({
  UpdateReminder: () => null,
}));
vi.mock("../src/features/audio/useHymns", () => ({
  useHymnCatalog: () => ({ tracks: [], status: "ready", refresh: vi.fn() }),
}));
vi.mock("../src/features/audio/useCloudPlaylists", () => ({
  useCloudPlaylists: () => ({ items: [], status: "ready", refresh: vi.fn() }),
}));

import {
  getRememberedMusicRoute,
  rememberMusicRoute,
  resetRememberedMusicRoute,
} from "../src/features/audio/music-route-memory";
import { resolveHymnSourceTarget } from "../src/features/audio/music-source";
import { Shell } from "../src/shared/Shell";

const biZh = (zh: string) => zh;
const biEn = (_zh: string, en: string) => en;

const cloudPlaylists: CloudPlaylist[] = [
  {
    id: "morning",
    titleZh: "清晨赞美",
    titleEn: "Morning Praise",
    descriptionZh: "晨间诗歌",
    descriptionEn: "Morning hymns",
    cover: "morning",
    hymnIds: ["grace", "praise"],
    enabled: true,
  },
];

const personalPlaylists: MusicPlaylist[] = [
  {
    id: "p-1",
    name: "晚间敬拜",
    hymns: [{ id: "grace", title: "奇异恩典" }],
  },
];

const catalogIds = new Set(["grace", "praise"]);

beforeEach(() => {
  vi.clearAllMocks();
  resetRememberedMusicRoute();
  shellMock.pathname = "/bible";
  shellMock.width = 393;
  shellMock.actions = [];
});

it("resolves all six playback source kinds accurately across locales", () => {
  expect(
    resolveHymnSourceTarget({
      source: { kind: "cloud", id: "morning", title: "旧快照" },
      hymnId: "grace",
      catalogIds,
      musicPlaylists: personalPlaylists,
      cloudPlaylists,
      cloudStatus: "ready",
      locale: "zh",
      bi: biZh,
    }),
  ).toEqual({
    source: { kind: "cloud", id: "morning", title: "清晨赞美" },
    title: "清晨赞美",
    route: {
      pathname: "/music/collection",
      params: { kind: "cloud", id: "morning", focusId: "grace" },
    },
    isFallback: false,
  });

  expect(
    resolveHymnSourceTarget({
      source: { kind: "cloud", id: "morning", title: "清晨赞美" },
      hymnId: "grace",
      catalogIds,
      musicPlaylists: personalPlaylists,
      cloudPlaylists,
      cloudStatus: "ready",
      locale: "en",
      bi: biEn,
    })?.title,
  ).toBe("Morning Praise");

  expect(
    resolveHymnSourceTarget({
      source: { kind: "personal", id: "p-1", title: "旧名字" },
      hymnId: "grace",
      catalogIds,
      musicPlaylists: personalPlaylists,
      cloudPlaylists,
      cloudStatus: "ready",
      locale: "zh",
      bi: biZh,
    }),
  ).toEqual({
    source: { kind: "personal", id: "p-1", title: "晚间敬拜" },
    title: "晚间敬拜",
    route: {
      pathname: "/music/collection",
      params: { kind: "personal", id: "p-1", focusId: "grace" },
    },
    isFallback: false,
  });

  expect(
    resolveHymnSourceTarget({
      source: { kind: "favorites" },
      hymnId: "grace",
      catalogIds,
      musicPlaylists: personalPlaylists,
      cloudPlaylists,
      cloudStatus: "ready",
      locale: "zh",
      bi: biZh,
    })?.route,
  ).toEqual({
    pathname: "/music/collection",
    params: { kind: "favorites", focusId: "grace" },
  });

  expect(
    resolveHymnSourceTarget({
      source: { kind: "recent" },
      hymnId: "grace",
      catalogIds,
      musicPlaylists: personalPlaylists,
      cloudPlaylists,
      cloudStatus: "ready",
      locale: "zh",
      bi: biZh,
    })?.title,
  ).toBe("最近播放");

  expect(
    resolveHymnSourceTarget({
      source: { kind: "catalog" },
      hymnId: "grace",
      catalogIds,
      musicPlaylists: personalPlaylists,
      cloudPlaylists,
      cloudStatus: "ready",
      locale: "zh",
      bi: biZh,
    })?.isFallback,
  ).toBe(false);

  expect(
    resolveHymnSourceTarget({
      source: { kind: "downloads" },
      hymnId: "grace",
      catalogIds,
      musicPlaylists: personalPlaylists,
      cloudPlaylists,
      cloudStatus: "ready",
      locale: "zh",
      bi: biZh,
    }),
  ).toEqual({
    source: { kind: "downloads" },
    title: "已下载",
    route: { pathname: "/music/downloads", params: { focusId: "grace" } },
    isFallback: false,
  });
});

it("keeps snapshot title while cloud playlists are loading, falls back to catalog when deleted/missing, and returns null for legacy local recordings", () => {
  expect(
    resolveHymnSourceTarget({
      source: { kind: "cloud", id: "morning", title: "清晨赞美" },
      hymnId: "grace",
      catalogIds,
      musicPlaylists: [],
      cloudPlaylists: [],
      cloudStatus: "loading",
      locale: "zh",
      bi: biZh,
    }),
  ).toMatchObject({
    title: "清晨赞美",
    isFallback: false,
  });

  // Cloud playlist removed once ready -> fallback to catalog
  expect(
    resolveHymnSourceTarget({
      source: { kind: "cloud", id: "removed-cloud", title: "已下线" },
      hymnId: "grace",
      catalogIds,
      musicPlaylists: [],
      cloudPlaylists,
      cloudStatus: "ready",
      locale: "zh",
      bi: biZh,
    }),
  ).toEqual({
    source: { kind: "catalog" },
    title: "全部歌曲",
    route: {
      pathname: "/music/collection",
      params: { kind: "catalog", focusId: "grace" },
    },
    isFallback: true,
  });

  // Deleted personal playlist -> fallback to catalog
  expect(
    resolveHymnSourceTarget({
      source: { kind: "personal", id: "deleted-id", title: "已删歌单" },
      hymnId: "grace",
      catalogIds,
      musicPlaylists: personalPlaylists,
      cloudPlaylists,
      cloudStatus: "ready",
      locale: "zh",
      bi: biZh,
    }),
  ).toMatchObject({
    source: { kind: "catalog" },
    title: "全部歌曲",
    isFallback: true,
  });

  // Legacy local recording not in catalog -> null
  expect(
    resolveHymnSourceTarget({
      source: null,
      hymnId: "local-only",
      catalogIds,
      musicPlaylists: personalPlaylists,
      cloudPlaylists,
      cloudStatus: "ready",
      locale: "zh",
      bi: biZh,
    }),
  ).toBeNull();
});

it.each([393, 1280])(
  "restores the remembered music subpage across tabs and returns to /music on re-tap at width %i",
  (width) => {
    shellMock.width = width;
    const savedRoute = {
      pathname: "/music/collection" as const,
      params: { kind: "cloud", id: "morning" },
    };
    rememberMusicRoute(savedRoute);
    expect(getRememberedMusicRoute()).toEqual(savedRoute);

    // Coming from /bible, tapping 聆听 restores the remembered subpage
    shellMock.pathname = "/bible";
    shellMock.actions = [];
    renderToStaticMarkup(React.createElement(Shell));
    shellMock.actions.find((a) => a.label === "聆听")!.onPress();
    expect(shellMock.navigate).toHaveBeenCalledExactlyOnceWith(savedRoute);

    // Already on /music/collection, tapping 聆听 returns to /music root and resets memory
    shellMock.navigate.mockClear();
    shellMock.pathname = "/music/collection";
    shellMock.actions = [];
    renderToStaticMarkup(React.createElement(Shell));
    shellMock.actions.find((a) => a.label === "聆听")!.onPress();
    expect(shellMock.navigate).toHaveBeenCalledExactlyOnceWith("/music");
    expect(getRememberedMusicRoute()).toBe("/music");
  },
);
