import React, { type PropsWithChildren, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { vi } from "vitest";
import type {
  AudioTrack,
  ChapterRecording,
  Locale,
} from "../../src/domain/models";
import type { FlatListProps, ImageProps } from "react-native";
import type {
  CloudPlaylist,
  HymnPlaybackSource,
  HymnReference,
} from "../../src/domain/music-library";
import type { OfflineState } from "../../src/domain/offline-audio";
import type { PublishedHymn } from "../../src/domain/hymns";
vi.mock("../../src/features/audio/HymnNowPlaying", () => ({
  HymnNowPlaying: () => null,
}));
vi.mock("../../src/features/audio/NowPlayingButton", () => ({
  NowPlayingButton: () => null,
}));
const ui = vi.hoisted(() => ({
  cursor: 0,
  cells: [] as unknown[],
  actions: [] as {
    label: string;
    onPress: () => unknown;
    disabled?: boolean;
    icon?: React.ElementType;
  }[],
  images: [] as ImageProps[],
  inputs: [] as {
    accessibilityLabel: string;
    onChangeText: (value: string) => void;
    onSubmitEditing?: () => void;
  }[],
  dialogs: [] as {
    title: string;
    visible: boolean;
    onClose: () => void;
    onDismiss?: () => void;
    dismissible?: boolean;
    heightMode?: string;
  }[],
  scrolls: [] as string[],
  listStart: 0,
  listSizes: [] as number[],
  scrollToOffset: vi.fn(),
  push: vi.fn(),
  navigate: vi.fn(),
  back: vi.fn(),
  replace: vi.fn(),
  canGoBack: true,
  deleteAudio: vi.fn(),
  chapterRecording: null as ChapterRecording | null,
  chapterTracks: [] as AudioTrack[],
  toggle: vi.fn(),
  playQueue: vi.fn(),
  setRate: vi.fn(),
  setVolume: vi.fn(),
  audioQueue: [] as AudioTrack[],
  audioTrack: null as Partial<AudioTrack> | null,
  audioQueueSource: null as HymnPlaybackSource | null,
  audioPlaying: true,
  hymns: [] as AudioTrack[],
  playlists: [] as CloudPlaylist[],
  cloudStatus: "ready" as "ready" | "offline" | "loading",
  hymnStatus: "ready" as "ready" | "offline" | "loading",
  refreshHymns: vi.fn(),
  refreshPlaylists: vi.fn(),
  lookupStatus: "found" as "found" | "loading" | "error" | "missing",
  lookupLanguage: "zh" as Locale,
  meaning: "家庭",
  width: 393,
  height: 852,
  locale: "zh",
  offline: {
    ready: true,
    chapters: {},
    assets: {},
    wifiOnly: true,
    transfers: {},
    network: "wifi",
  } as OfflineState,
  prepareHymn: vi.fn(),
  prepareHymns: vi.fn(),
  enqueue: vi.fn(),
  pauseDownload: vi.fn(),
  resumeDownload: vi.fn(),
  removeDownload: vi.fn(),
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof React>()),
  useState: (initial: unknown) => {
    const i = ui.cursor++;
    if (!(i in ui.cells))
      ui.cells[i] = typeof initial === "function" ? initial() : initial;
    return [
      ui.cells[i],
      (next: unknown) => {
        ui.cells[i] = typeof next === "function" ? next(ui.cells[i]) : next;
      },
    ];
  },
  useRef: (initial: unknown) => {
    const i = ui.cursor++;
    if (!(i in ui.cells)) ui.cells[i] = { current: initial };
    return ui.cells[i];
  },
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));
vi.mock("react-native", () => ({
  Platform: { OS: "web", select: <T>(options: { web?: T }) => options.web },
  BackHandler: { addEventListener: () => ({ remove() {} }) },
  KeyboardAvoidingView: ({ children }: PropsWithChildren) =>
    React.createElement("div", null, children),
  View: ({
    children,
    accessibilityRole,
    accessibilityLabel,
  }: PropsWithChildren<{
    accessibilityRole?: string;
    accessibilityLabel?: string;
  }>) =>
    React.createElement(
      "div",
      { role: accessibilityRole, "aria-label": accessibilityLabel },
      children,
    ),
  ScrollView: ({ children }: PropsWithChildren) => {
    const html = renderToStaticMarkup(
      React.createElement("article", null, children),
    );
    ui.scrolls.push(html);
    return React.createElement("article", {
      dangerouslySetInnerHTML: { __html: html },
    });
  },
  FlatList: ({
    data,
    renderItem,
    initialNumToRender = 10,
    ListHeaderComponent,
    ListEmptyComponent,
    ListFooterComponent,
    ref,
  }: FlatListProps<HymnReference> & {
    ref?: React.RefObject<{ scrollToOffset: typeof ui.scrollToOffset } | null>;
  }) => {
    ui.listSizes.push(data?.length ?? 0);
    if (ref) ref.current = { scrollToOffset: ui.scrollToOffset };
    const renderSlot = (slot: typeof ListHeaderComponent) =>
      typeof slot === "function" ? React.createElement(slot) : slot;
    return React.createElement(
      "article",
      null,
      renderSlot(ListHeaderComponent),
      data?.length
        ? Array.from(data)
            .slice(ui.listStart, ui.listStart + initialNumToRender)
            .map((item, offset) =>
              React.createElement(
                React.Fragment,
                { key: item.id },
                renderItem?.({
                  item,
                  index: ui.listStart + offset,
                  separators: {
                    highlight() {},
                    unhighlight() {},
                    updateProps() {},
                  },
                }),
              ),
            )
        : renderSlot(ListEmptyComponent),
      renderSlot(ListFooterComponent),
    );
  },
  TextInput: (props: (typeof ui.inputs)[number]) => {
    ui.inputs.push(props);
    return React.createElement("input");
  },
  Pressable: ({
    children,
    onPress,
    accessibilityLabel,
    disabled,
    accessibilityRole,
    accessibilityState,
    "aria-checked": ariaChecked,
  }: PropsWithChildren<{
    onPress: () => unknown;
    accessibilityLabel?: string;
    disabled?: boolean;
    accessibilityRole?: string;
    accessibilityState?: { checked?: boolean };
    "aria-checked"?: boolean;
  }>) => {
    ui.actions.push({
      label:
        accessibilityLabel ??
        renderToStaticMarkup(
          React.createElement("span", null, children),
        ).replace(/<[^>]*>/g, ""),
      onPress,
      disabled,
    });
    return React.createElement(
      "button",
      {
        role: accessibilityRole,
        "aria-label": accessibilityLabel,
        "aria-checked": ariaChecked ?? accessibilityState?.checked,
      },
      children,
    );
  },
  useWindowDimensions: () => ({ width: ui.width, height: ui.height }),
  Linking: { openURL: vi.fn() },
  Image: (props: ImageProps) => {
    ui.images.push(props);
    return null;
  },
  ImageBackground: ({ children }: PropsWithChildren) =>
    React.createElement("div", null, children),
  ActivityIndicator: () => null,
}));
vi.mock("lucide-react-native", () =>
  Object.fromEntries(
    [
      "Search",
      "Clock",
      "ArrowLeft",
      "Plus",
      "ArrowUpRight",
      "BookMarked",
      "MessageCircle",
      "Trash2",
      "Headphones",
      "CalendarDays",
      "Sprout",
      "ArrowRight",
      "Check",
      "Eye",
      "EyeOff",
      "ArrowUpDown",
      "Undo2",
      "X",
      "Settings2",
      "BookOpen",
      "ChevronDown",
      "ChevronUp",
      "Info",
      "PencilLine",
      "Play",
      "Pause",
      "Music2",
      "Download",
      "Bookmark",
      "ChevronRight",
      "ChevronLeft",
      "Settings",
      "Heart",
      "ListMusic",
      "AudioLines",
      "ArrowUp",
      "ArrowDown",
      "Cloud",
      "RefreshCw",
      "MoreHorizontal",
      "Wifi",
      "Archive",
      "FolderOpen",
      "Upload",
      "ShieldCheck",
      "ArrowLeft",
    ].map((name) => [name, () => null]),
  ),
);
vi.mock("expo-router", () => ({
  useFocusEffect: () => {},
  router: {
    push: ui.push,
    navigate: ui.navigate,
    canGoBack: () => ui.canGoBack,
    back: ui.back,
    replace: ui.replace,
  },
}));
vi.mock("react-native-svg", () => ({
  default: () => null,
  Circle: () => null,
  Line: () => null,
  Path: () => null,
}));
vi.mock("expo-linear-gradient", () => ({
  LinearGradient: ({ children }: PropsWithChildren) =>
    React.createElement("div", null, children),
}));
vi.mock("expo-document-picker", () => ({ getDocumentAsync: vi.fn() }));
vi.mock("../../src/shared/i18n", () => ({
  useI18n: () => ({
    bi: (zh: string, en: string) => (ui.locale === "en" ? en : zh),
    locale: ui.locale,
  }),
}));
vi.mock("../../src/shared/ui", () => {
  const Button = ({
    children,
    onPress,
    disabled,
    label,
  }: PropsWithChildren<{
    onPress: () => unknown;
    disabled?: boolean;
    label?: string;
  }>) => {
    ui.actions.push({
      label: label ?? React.Children.toArray(children).join(""),
      onPress,
      disabled,
    });
    return React.createElement("button", null, children);
  };
  return {
    Txt: ({ children }: PropsWithChildren) =>
      React.createElement("span", null, children),
    Eyebrow: ({ children }: PropsWithChildren) =>
      React.createElement("small", null, children),
    Panel: ({ children }: PropsWithChildren) =>
      React.createElement("div", null, children),
    Button,
    Pill: Button,
    IconButton: ({
      label,
      onPress,
      disabled,
      icon,
    }: {
      label: string;
      onPress: () => unknown;
      disabled?: boolean;
      icon?: React.ElementType;
    }) => {
      ui.actions.push({ label, onPress, disabled, icon });
      return React.createElement("button", null, label);
    },
    Dialog: ({
      children,
      header,
      footer,
      ...props
    }: PropsWithChildren<
      (typeof ui.dialogs)[number] & {
        header?:
          | ReactNode
          | ((p: { onClose: () => void; dismissible: boolean }) => ReactNode);
        footer?: ReactNode;
      }
    >) => {
      ui.dialogs.push(props);
      if (!props.visible) return null;
      return React.createElement(
        "section",
        null,
        typeof header === "function"
          ? header({
              onClose: props.onClose,
              dismissible: props.dismissible !== false,
            })
          : (header ?? props.title),
        React.createElement("main", null, children),
        React.createElement("footer", null, footer),
      );
    },
    inputStyle: () => ({}),
  };
});
vi.mock("../../src/state/app-store", async (original) => {
  const actual = await original<typeof import("../../src/state/app-store")>();
  const store = actual.useAppStore;
  return {
    flushAppStorage: vi.fn().mockResolvedValue(undefined),
    useAppStore: Object.assign(
      (select: (s: ReturnType<typeof store.getState>) => unknown) =>
        select(store.getState()),
      store,
    ),
  };
});
vi.mock("../../src/features/audio/AudioProvider", () => ({
  useAudio: () => ({
    playQueue: ui.playQueue,
    setRepeat: vi.fn(),
    setRate: ui.setRate,
    setVolume: ui.setVolume,
    track: ui.audioTrack ?? { id: "song-1" },
    queue: ui.audioQueue,
    queueSource: ui.audioQueueSource,
    playing: ui.audioPlaying,
    toggle: ui.toggle,
  }),
}));
vi.mock("../../src/features/audio/media-storage", () => ({
  audioUri: vi.fn(),
  saveAudio: vi.fn(),
  deleteAudio: ui.deleteAudio,
}));
vi.mock("../../src/features/vocabulary/useWordLookup", () => ({
  useWordLookup: () => ({
    entry:
      ui.lookupStatus === "found"
        ? {
            word: "family",
            lemma: "family",
            phonetic: "/family/",
            type: "noun",
            meaning: ui.meaning,
            source: "ECDICT",
            language: ui.lookupLanguage,
          }
        : null,
    status: ui.lookupStatus,
    definitionLocale: "zh",
    retry: vi.fn(),
  }),
}));
vi.mock("../../src/features/vocabulary/WordPronunciationButton", () => ({
  WordPronunciationButton: ({ compact = false }: { compact?: boolean }) =>
    React.createElement(
      "button",
      { "data-pronunciation": compact ? "compact" : "full" },
      "Pronounce",
    ),
}));
export function draw(element: ReactNode) {
  ui.cursor = 0;
  ui.actions = [];
  ui.images = [];
  ui.inputs = [];
  ui.dialogs = [];
  ui.scrolls = [];
  return renderToStaticMarkup(element);
}
export function press(label: string) {
  const action = ui.actions.find((a) => a.label === label);
  if (!action)
    throw new Error(
      "Missing action " +
        label +
        "; available: " +
        ui.actions.map((a) => a.label).join(", "),
    );
  return action.onPress();
}
export function resetUI() {
  ui.cells = [];
  ui.listStart = 0;
  ui.listSizes = [];
  ui.chapterRecording = null;
  ui.chapterTracks = [];
  ui.cursor = 0;
  vi.clearAllMocks();
  ui.canGoBack = true;
  ui.lookupStatus = "found";
  ui.lookupLanguage = "zh";
  ui.meaning = "家庭";
  ui.width = 393;
  ui.height = 852;
  ui.locale = "zh";
  ui.hymns = [];
  ui.audioQueue = [];
  ui.audioTrack = null;
  ui.audioQueueSource = null;
  ui.audioPlaying = true;
  ui.playlists = [];
  ui.cloudStatus = "ready";
  ui.hymnStatus = "ready";
  ui.offline = {
    ready: true,
    chapters: {},
    assets: {},
    wifiOnly: true,
    transfers: {},
    network: "wifi",
  };
}

export { ui };
vi.mock("../../src/features/downloads/OfflineAudioProvider", () => {
  const getOffline = () => ({
    state: ui.offline,
    prepareHymn: ui.prepareHymn,
    prepareHymns: ui.prepareHymns,
    enqueue: ui.enqueue,
    pause: ui.pauseDownload,
    resume: ui.resumeDownload,
    remove: ui.removeDownload,
  });
  return {
    useOfflineAudio: getOffline,
    useOfflineAudioCatalog: getOffline,
  };
});

vi.mock("../../src/shared/theme", () => ({
  colors: {},
  fonts: {},
  images: { morning: 1, mountains: 2, lake: 3 },
  typeScale: { caption: 12, label: 13, body: 14 },
}));
vi.mock("../../src/features/audio/catalog", () => ({
  chapterTracks: () => ui.chapterTracks,
  hymns: (_locale: string, items: PublishedHymn[] = []) =>
    items.map((hymn) => ({
      id: hymn.id,
      title: hymn.titleZh,
      subtitle: hymn.subtitleZh,
      hymn,
      kind: "hymn",
      source: { uri: `https://example.test${hymn.audioPath}` },
      artwork: 1,
    })),
  customTrack: () => null,
}));
vi.mock("../../src/config/resources", () => ({
  resourceServerUrl: () => "https://example.test",
}));

vi.mock("../../src/features/audio/useHymns", () => ({
  useHymns: () => ui.hymns,
  useHymnCatalog: () => ({
    tracks: ui.hymns,
    status: ui.hymnStatus,
    refresh: ui.refreshHymns,
  }),
}));
vi.mock("../../src/features/audio/useCloudPlaylists", () => ({
  useCloudPlaylists: () => ({
    items: ui.playlists,
    status: ui.cloudStatus,
    refresh: ui.refreshPlaylists,
  }),
}));

vi.mock("../../src/data/audio-repository", () => ({
  getChapterRecording: () => ui.chapterRecording,
}));
