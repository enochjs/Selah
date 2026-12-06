import React, { type PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import type { AudioTrack } from "../src/domain/models";
import type { HymnPlaybackSource } from "../src/domain/music-library";
import type { ResolvedHymnSourceTarget } from "../src/features/audio/music-source";

const ui = vi.hoisted(() => ({
  track: { kind: "hymn" } as AudioTrack | null,
  queueSource: null as HymnPlaybackSource | null,
  sourceTarget: null as ResolvedHymnSourceTarget | null,
  section: null as "settings" | "queue" | null,
  hasHistory: true,
  back: vi.fn(),
  replace: vi.fn(),
  navigate: vi.fn(),
  share: vi.fn(),
  actions: [] as { label: string; press: () => void }[],
  request: undefined as undefined | ((section: "settings" | "queue") => void),
  controls: undefined as
    | undefined
    | {
        visible: boolean;
        initialSection: string;
        onClose: () => void;
        sourceTitle?: string;
        onOpenSource?: () => void;
      },
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof React>()),
  useState: () => [
    ui.section,
    (section: typeof ui.section) => {
      ui.section = section;
    },
  ],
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
      ui.actions.push({ label: accessibilityLabel, press: onPress });
    }
    return React.createElement("button", { "aria-label": accessibilityLabel }, children);
  },
}));
vi.mock("expo-router", () => ({
  router: {
    canGoBack: () => ui.hasHistory,
    back: ui.back,
    replace: ui.replace,
    navigate: ui.navigate,
  },
}));
vi.mock("lucide-react-native", () => ({
  ArrowLeft: () => null,
  ChevronRight: () => null,
  MoreHorizontal: () => null,
  Share2: () => null,
}));
vi.mock("../src/features/audio/music-source", () => ({
  useHymnSourceTarget: () => ui.sourceTarget,
}));
vi.mock("../src/features/audio/useHymnShare", () => ({
  useHymnShare: (track: AudioTrack | null) =>
    track?.hymn ? () => ui.share(track.id) : undefined,
}));
vi.mock("../src/shared/theme", () => ({ colors: {}, fonts: {} }));
vi.mock("../src/shared/i18n", () => ({
  useI18n: () => ({ bi: (zh: string) => zh }),
}));
vi.mock("../src/shared/ui", () => ({
  Txt: ({ children }: PropsWithChildren) =>
    React.createElement("span", null, children),
  IconButton: ({ label, onPress }: { label: string; onPress: () => void }) => {
    ui.actions.push({ label, press: onPress });
    return null;
  },
  Button: ({
    children,
    onPress,
  }: PropsWithChildren<{ onPress: () => void }>) => {
    ui.actions.push({ label: String(children), press: onPress });
    return null;
  },
}));
vi.mock("../src/features/audio/AudioProvider", () => ({
  useAudio: () => ({ track: ui.track, queueSource: ui.queueSource }),
}));
vi.mock("../src/features/audio/HymnNowPlaying", () => ({
  HymnNowPlaying: ({
    onRequestControls,
  }: {
    onRequestControls: NonNullable<typeof ui.request>;
  }) => {
    ui.request = onRequestControls;
    return React.createElement("div", null, "song-player");
  },
}));
vi.mock("../src/features/audio/AudioControlsDialog", () => ({
  AudioControlsDialog: (props: typeof ui.controls) => {
    ui.controls = props;
    return null;
  },
}));
import HymnPlayerScreen from "../src/app/now-playing";
const render = () =>
  renderToStaticMarkup(React.createElement(HymnPlayerScreen));
beforeEach(() => {
  vi.clearAllMocks();
  ui.actions = [];
  ui.section = null;
  ui.track = { kind: "hymn" } as AudioTrack;
  ui.queueSource = null;
  ui.sourceTarget = null;
  ui.hasHistory = true;
});
it("renders a standalone player and returns through history", () => {
  expect(render()).toContain("song-player");
  ui.actions.find((action) => action.label === "返回聆听")!.press();
  expect(ui.back).toHaveBeenCalledOnce();
  expect(ui.replace).not.toHaveBeenCalled();
});
it("returns to the library when opened directly without history", () => {
  ui.hasHistory = false;
  render();
  ui.actions[0].press();
  expect(ui.replace).toHaveBeenCalledWith("/music");
});
it.each(["queue", "settings"] as const)(
  "opens %s on top of the player and closes it in place",
  (section) => {
    render();
    ui.request!(section);
    render();
    expect(ui.controls).toMatchObject({
      visible: true,
      initialSection: section,
    });
    ui.controls!.onClose();
    render();
    expect(ui.controls!.visible).toBe(false);
    expect(ui.back).not.toHaveBeenCalled();
  },
);
it("offers the song library when no hymn is selected", () => {
  ui.track = null;
  expect(render()).not.toContain("song-player");
  ui.actions.find((action) => action.label === "浏览诗歌")!.press();
  expect(ui.replace).toHaveBeenCalledWith("/music");
});

it("opens playback settings from the page header", () => {
  render();
  const settings = ui.actions.find((action) => action.label === "播放设置");
  expect(settings).toBeDefined();
  settings!.press();
  render();
  expect(ui.controls).toMatchObject({
    visible: true,
    initialSection: "settings",
  });
  expect(ui.back).not.toHaveBeenCalled();
});

it("shares the currently playing public hymn and hides sharing for local songs", () => {
  ui.track = { kind: "hymn", id: "personal" } as AudioTrack;
  render();
  expect(
    ui.actions.find((action) => action.label === "分享诗歌"),
  ).toBeUndefined();

  ui.track = {
    kind: "hymn",
    id: "published-song",
    hymn: { id: "published-song" },
  } as AudioTrack;
  render();
  ui.actions.find((action) => action.label === "分享诗歌")?.press();
  expect(ui.share).toHaveBeenCalledExactlyOnceWith("published-song");
});

it("shows clickable source playlist header and forwards source navigation to AudioControlsDialog", () => {
  ui.track = { kind: "hymn", id: "grace" } as AudioTrack;
  ui.sourceTarget = {
    source: { kind: "cloud", id: "morning", title: "清晨歌单" },
    title: "清晨歌单",
    route: {
      pathname: "/music/collection",
      params: { kind: "cloud", id: "morning", focusId: "grace" },
    },
    isFallback: false,
  };
  const html = render();
  expect(html).toContain("正在播放自");
  expect(html).toContain("清晨歌单");
  ui.actions.find((action) => action.label === "返回歌单：清晨歌单")?.press();
  expect(ui.navigate).toHaveBeenCalledWith(ui.sourceTarget.route);

  ui.navigate.mockClear();
  expect(ui.controls?.sourceTitle).toBe("清晨歌单");
  ui.controls?.onOpenSource?.();
  expect(ui.navigate).toHaveBeenCalledWith(ui.sourceTarget.route);
});

it("keeps static header title when no playlist source target exists", () => {
  ui.sourceTarget = null;
  const html = render();
  expect(html).toContain("此刻 · 聆听");
  expect(html).not.toContain("正在播放自");
  expect(ui.controls?.sourceTitle).toBeUndefined();
  expect(ui.controls?.onOpenSource).toBeUndefined();
});
