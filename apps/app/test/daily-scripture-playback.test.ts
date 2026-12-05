import React, { type PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AudioSession, type AudioPort } from "../src/domain/audio-session";
import type {
  AudioTrack,
  ChapterRecording,
  Locale,
  RepeatMode,
} from "../src/domain/models";

const context = vi.hoisted(() => ({
  tracksByLocale: { zh: [] as AudioTrack[], en: [] as AudioTrack[] },
  recordingByLocale: {
    zh: null as ChapterRecording | null,
    en: null as ChapterRecording | null,
  },
  server: "https://example.test" as string | null,
  locale: "zh" as Locale,
  state: {
    bookId: "john",
    chapter: 5,
    selectedVerse: 3,
    primaryLocale: "zh" as Locale,
    repeatMode: "off" as RepeatMode,
    scriptureRepeatMode: "chapter" as RepeatMode,
  },
  subscribers: new Set<
    (
      state: { primaryLocale: Locale },
      previous: { primaryLocale: Locale },
    ) => void
  >(),
  notify: vi.fn(),
  setFollowingNarration: vi.fn(),
  setScriptureRepeatMode: vi.fn(),
  setRepeatMode: vi.fn(),
  states: [] as unknown[],
  stateCursor: 0,
  memos: [] as { value: unknown; deps?: unknown[] }[],
  memoCursor: 0,
  refs: [] as { current: unknown }[],
  refCursor: 0,
  effectCleanups: [] as (() => void)[],
  effectsRan: false,
  player: {
    replace: vi.fn(),
    seekTo: vi.fn(async () => {}),
    play: vi.fn(),
    pause: vi.fn(),
    setActiveForLockScreen: vi.fn(),
    updateLockScreenMetadata: vi.fn(),
    addListener: vi.fn(() => ({ remove() {} })),
    currentTime: 0,
    playing: false,
    duration: 60,
  },
  loopRanges: [] as unknown[],
}));

vi.mock("react", async (original) => {
  const actual = await original<typeof React>();
  return {
    ...actual,
    useState: (initial: unknown) => {
      const idx = context.stateCursor++;
      if (!(idx in context.states)) {
        context.states[idx] =
          typeof initial === "function"
            ? (initial as () => unknown)()
            : initial;
      }
      const setState = (next: unknown) => {
        context.states[idx] =
          typeof next === "function"
            ? (next as (prev: unknown) => unknown)(context.states[idx])
            : next;
      };
      return [context.states[idx], setState];
    },
    useMemo: (factory: () => unknown, deps?: unknown[]) => {
      const idx = context.memoCursor++;
      const prev = context.memos[idx];
      const same =
        prev &&
        prev.deps &&
        deps &&
        prev.deps.length === deps.length &&
        prev.deps.every((d, i) => Object.is(d, deps[i]));
      if (same) return prev.value;
      const value = factory();
      context.memos[idx] = { value, deps };
      return value;
    },
    useRef: (initial: unknown) => {
      const idx = context.refCursor++;
      if (!context.refs[idx]) context.refs[idx] = { current: initial };
      return context.refs[idx];
    },
    useCallback: (fn: unknown) => fn,
    useEffect: (effect: () => void | (() => void)) => {
      if (!context.effectsRan) {
        const cleanup = effect();
        if (typeof cleanup === "function") context.effectCleanups.push(cleanup);
      }
    },
  };
});
vi.mock("react-native", () => ({
  Platform: { OS: "web" },
  AppState: { addEventListener: () => ({ remove() {} }) },
}));
vi.mock("expo-asset", () => ({ Asset: { loadAsync: vi.fn() } }));
vi.mock("expo-audio", () => ({
  useAudioPlayer: () => context.player,
  useAudioPlayerStatus: () => ({
    playing: context.player.playing,
    currentTime: context.player.currentTime,
    duration: context.player.duration,
    isBuffering: false,
    didJustFinish: false,
  }),
  setAudioModeAsync: async () => {},
}));
vi.mock("../src/config/resources", () => ({
  resourceServerUrl: () => context.server,
}));
vi.mock("../src/data/audio-repository", () => ({
  getChapterRecording: (_bookId: string, _chapter: number, locale: Locale) =>
    context.recordingByLocale[locale],
}));
vi.mock("../src/features/audio/catalog", () => ({
  chapterTracks: (_bookId: string, _chapter: number, locale: Locale) =>
    context.tracksByLocale[locale],
}));
vi.mock("../src/features/audio/create-range-playback", () => ({
  createRangePlayback: () => ({
    replace: context.player.replace,
    seekTo: context.player.seekTo,
    play: () => {
      context.player.playing = true;
      context.player.play();
    },
    pause: () => {
      context.player.playing = false;
      context.player.pause();
    },
    configure: () => {},
    handlesLoopRange: true,
    handlesStopRange: true,
    setLoopRange: async (range: unknown) => {
      context.loopRanges.push(range);
    },
    status: (s: unknown) => s,
    get currentTime() {
      return context.player.currentTime;
    },
    get playing() {
      return context.player.playing;
    },
  }),
}));
vi.mock("../src/data/resource-info", () => ({ englishVersion: "NIV" }));
vi.mock("../src/data/offline-audio-runtime", () => ({
  downloadManager: { resolveSource: async (source: unknown) => source },
}));
vi.mock("../src/data/update-artifact", () => ({
  createUpdateArtifactPort: () => ({ installed: () => ({ buildNumber: 1 }) }),
}));
vi.mock("../src/data/playback-checkpoint-storage", () => ({
  playbackCheckpointStorage: {
    read: async () => null,
    write: async () => {},
    clear: async () => {},
  },
}));
vi.mock("../src/features/audio/useHymns", () => ({
  useHymnCatalog: () => ({ tracks: [], status: "ready" }),
}));
vi.mock("../src/shared/i18n", () => ({
  useI18n: () => ({
    locale: context.locale,
    bi: (zh: string, en: string) => (context.locale === "zh" ? zh : en),
  }),
}));
vi.mock("../src/state/app-store", () => {
  const storeState = () => ({
    ...context.state,
    locale: context.locale,
    notify: context.notify,
    setFollowingNarration: context.setFollowingNarration,
    setScriptureRepeatMode: (mode: RepeatMode) => {
      context.state.scriptureRepeatMode = mode;
      context.setScriptureRepeatMode(mode);
    },
    setRepeatMode: (mode: RepeatMode) => {
      context.state.repeatMode = mode;
      context.setRepeatMode(mode);
    },
  });
  return {
    flushAppStorage: async () => {},
    useAppStore: Object.assign(
      (select: (state: ReturnType<typeof storeState>) => unknown) =>
        select(storeState()),
      {
        getState: storeState,
        subscribe: (
          callback: (
            state: { primaryLocale: Locale },
            previous: { primaryLocale: Locale },
          ) => void,
        ) => {
          context.subscribers.add(callback);
          return () => context.subscribers.delete(callback);
        },
      },
    ),
  };
});

import { AudioProvider, useAudio } from "../src/features/audio/AudioProvider";
import {
  resolveScripturePlayback,
  type ScriptureReference,
} from "../src/features/audio/scripture-playback";
import { useScripturePlayback } from "../src/features/audio/useScripturePlayback";

const reference = { bookId: "john", chapter: 5, verse: 3, endVerse: 4 };
const sourceEn = { uri: "https://example.test/john-5-en.mp3" };
const sourceZh = { uri: "https://example.test/john-5-zh.mp3" };
const baseTrackEn: AudioTrack = {
  id: "john-5-3-en",
  title: "John 5:3",
  subtitle: "",
  kind: "scripture",
  bookId: "john",
  chapter: 5,
  verse: 3,
  locale: "en",
  source: sourceEn,
  artwork: 1,
  startTime: 4,
  endTime: 10,
};
const baseTrackZh: AudioTrack = {
  ...baseTrackEn,
  id: "john-5-3-zh",
  title: "约翰福音 5:3",
  locale: "zh",
  source: sourceZh,
};
const baseRecording: ChapterRecording = {
  path: "/john-5.mp3",
  duration: 60,
  alignmentStatus: "partial",
  segments: [],
};

let audio: ReturnType<typeof useAudio>;
let hookResult: ReturnType<typeof useScripturePlayback>;

function Probe({
  refTarget,
  children,
}: PropsWithChildren<{ refTarget?: ScriptureReference | null }>) {
  audio = useAudio();
  hookResult = useScripturePlayback(refTarget);
  return children ?? null;
}

function renderProvider(refTarget?: ScriptureReference | null, reset = false) {
  if (reset) {
    context.states = [];
    context.memos = [];
    context.refs = [];
    context.subscribers.clear();
    context.effectCleanups = [];
    context.effectsRan = false;
  }
  context.stateCursor = 0;
  context.memoCursor = 0;
  context.refCursor = 0;
  renderToStaticMarkup(
    React.createElement(
      AudioProvider,
      null,
      React.createElement(Probe, { refTarget }),
    ),
  );
  context.effectsRan = true;
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  context.server = "https://example.test";
  context.locale = "zh";
  context.state = {
    bookId: "john",
    chapter: 5,
    selectedVerse: 3,
    primaryLocale: "en",
    repeatMode: "off",
    scriptureRepeatMode: "chapter",
  };
  context.tracksByLocale = {
    en: [
      baseTrackEn,
      {
        ...baseTrackEn,
        id: "john-5-4-en",
        title: "John 5:4",
        verse: 4,
        startTime: 11,
        endTime: 16,
      },
      {
        ...baseTrackEn,
        id: "john-5-5-en",
        title: "John 5:5",
        verse: 5,
        startTime: 17,
        endTime: 22,
      },
    ],
    zh: [
      baseTrackZh,
      {
        ...baseTrackZh,
        id: "john-5-4-zh",
        title: "约翰福音 5:4",
        verse: 4,
        startTime: 11,
        endTime: 16,
      },
      {
        ...baseTrackZh,
        id: "john-5-5-zh",
        title: "约翰福音 5:5",
        verse: 5,
        startTime: 17,
        endTime: 22,
      },
    ],
  };
  context.recordingByLocale = {
    en: baseRecording,
    zh: baseRecording,
  };
  context.player.currentTime = 0;
  context.player.playing = false;
  context.loopRanges = [];
});

describe("resolveScripturePlayback (P2, P7)", () => {
  it("rejects an excerpt with a verse that the source did not narrate", () => {
    context.tracksByLocale.en = [baseTrackEn];
    context.recordingByLocale.en = {
      ...baseRecording,
      missingVerses: [{ verse: 4, reason: "not-narrated-in-source" }],
    };
    expect(resolveScripturePlayback(reference, "en", "passage")).toEqual({
      unavailable: "missing",
    });
  });

  it("uses only original chapter ranges for the requested verses", () => {
    context.tracksByLocale.en = [
      { ...baseTrackEn, verse: 2, startTime: 0, endTime: 4 },
      {
        ...baseTrackEn,
        source: { uri: "https://example.test/verse-3.mp3" },
        startTime: undefined,
        endTime: undefined,
        chapterAudio: { source: sourceEn, startTime: 4, endTime: 10 },
      },
      {
        ...baseTrackEn,
        id: "john-5-4-en",
        verse: 4,
        startTime: 11,
        endTime: 16,
      },
      { ...baseTrackEn, verse: 5, startTime: 17, endTime: 19 },
    ];
    const result = resolveScripturePlayback(reference, "en", "passage");
    expect(result).toMatchObject({
      index: 0,
      tracks: [
        { source: sourceEn, verse: 3, startTime: 4, endTime: 10 },
        { source: sourceEn, verse: 4, startTime: 11, endTime: 16 },
      ],
    });
  });

  it("rejects unverified and merged boundaries that include outside verses", () => {
    context.tracksByLocale.en = [
      baseTrackEn,
      {
        ...baseTrackEn,
        verse: 4,
        coveredVerses: [4, 5],
        startTime: 11,
        endTime: 16,
      },
    ];
    expect(resolveScripturePlayback(reference, "en", "passage")).toEqual({
      unavailable: "unaligned",
    });
    context.recordingByLocale.en = {
      ...baseRecording,
      alignmentStatus: "review-required",
    };
    context.tracksByLocale.en = [baseTrackEn];
    expect(
      resolveScripturePlayback({ ...reference, endVerse: 3 }, "en", "passage"),
    ).toEqual({ unavailable: "unaligned" });
  });

  it("disables daily playback without a configured server even when a chapter is downloaded", () => {
    context.tracksByLocale.en = [
      { ...baseTrackEn, source: { uri: "file:///john-5.mp3" } },
    ];
    context.server = null;
    const singleVerse = { ...reference, endVerse: 3 };
    expect(resolveScripturePlayback(singleVerse, "en", "passage")).toEqual({
      unavailable: "server",
    });
    expect(resolveScripturePlayback(singleVerse, "en", "chapter")).toEqual({
      tracks: context.tracksByLocale.en,
      index: 0,
    });
  });
});

describe("multi-verse passage playback (P3)", () => {
  it("plays verses 1 -> 2 -> 3 sequentially and stops without advancing to the next chapter", async () => {
    const portState = { currentTime: 0, playing: false };
    const port: AudioPort = {
      replace: vi.fn(),
      seekTo: vi.fn(async (t) => {
        portState.currentTime = t;
      }),
      play: vi.fn(() => {
        portState.playing = true;
      }),
      pause: vi.fn(() => {
        portState.playing = false;
      }),
      configure: vi.fn(),
      handlesLoopRange: true,
      handlesStopRange: false,
      setLoopRange: vi.fn(async () => {}),
      get currentTime() {
        return portState.currentTime;
      },
      get playing() {
        return portState.playing;
      },
    };
    const continueQueue = vi.fn(() => [baseTrackEn]);
    const selections: number[] = [];
    const session = new AudioSession(
      port,
      (_q, idx) => selections.push(idx),
      vi.fn(),
      undefined,
      continueQueue,
    );

    const threeVerse = resolveScripturePlayback(
      { bookId: "john", chapter: 5, verse: 3, endVerse: 5 },
      "en",
      "passage",
    );
    if (!("tracks" in threeVerse)) throw new Error("expected tracks");
    expect(threeVerse.tracks).toHaveLength(3);

    await session.playQueue(threeVerse.tracks, 0, "off");
    expect(session.index).toBe(0);
    expect(session.isPlaying).toBe(true);

    await session.onStatus({ currentTime: 11.2, playing: true });
    expect(session.index).toBe(1);
    expect(session.isPlaying).toBe(true);

    await session.onStatus({ currentTime: 17.2, playing: true });
    expect(session.index).toBe(2);
    expect(session.isPlaying).toBe(true);

    await session.onStatus({ currentTime: 22.0, playing: true });
    expect(session.isPlaying).toBe(false);
    expect(port.pause).toHaveBeenCalled();
    expect(continueQueue).not.toHaveBeenCalled();
    expect(selections).toEqual([0, 1, 2]);
  });
});

describe("AudioProvider passage repeat, isolation, and language switch (P1, P2, P4, P5, P6, P7, P8)", () => {
  it("passes bounded range tracks to playQueue for a single verse (P2)", async () => {
    const single = { bookId: "john", chapter: 5, verse: 3 };
    renderProvider(single, true);
    const playSpy = vi.spyOn(AudioSession.prototype, "playQueue");

    hookResult.passage?.toggle();
    expect(playSpy).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          source: sourceEn,
          startTime: 4,
          endTime: 10,
          scripturePassage: { verse: 3, endVerse: 3 },
        }),
      ],
      0,
      "off",
      undefined,
    );
  });

  it("starts directly in single-verse loop when repeat is enabled before playing (P4)", async () => {
    const single = { bookId: "john", chapter: 5, verse: 3 };
    renderProvider(single, true);
    expect(hookResult.passage?.repeat).toBe(false);

    // Enable repeat BEFORE pressing play, then re-render so AudioProvider reflects updated state
    hookResult.passage?.toggleRepeat();
    renderProvider(single);
    expect(hookResult.passage?.repeat).toBe(true);

    hookResult.passage?.toggle();
    await vi.waitFor(() => expect(context.player.play).toHaveBeenCalledOnce());
    expect(context.loopRanges.at(-1)).toEqual({ startTime: 4, endTime: 10 });
  });

  it("toggles repeat in place via session.configure preserving position and paused state (P5)", async () => {
    const single = { bookId: "john", chapter: 5, verse: 3 };
    renderProvider(single, true);
    const configureSpy = vi.spyOn(AudioSession.prototype, "configure");
    const playQueueSpy = vi.spyOn(AudioSession.prototype, "playQueue");

    hookResult.passage?.toggle();
    await vi.waitFor(() => expect(context.player.play).toHaveBeenCalledOnce());
    renderProvider(single);
    playQueueSpy.mockClear();

    // Advance to mid-verse (t = 7s) and pause
    context.player.currentTime = 7;
    hookResult.passage?.toggle();
    renderProvider(single);
    expect(hookResult.passage?.playing).toBe(false);

    // Toggle repeat while paused: uses session.configure, not playQueue; keeps paused state & position 7s
    hookResult.passage?.toggleRepeat();
    expect(configureSpy).toHaveBeenCalledWith({ repeat: "verse" });
    expect(playQueueSpy).not.toHaveBeenCalled();
    await vi.waitFor(() =>
      expect(context.loopRanges.at(-1)).toEqual({ startTime: 4, endTime: 10 }),
    );
    expect(context.player.seekTo).toHaveBeenLastCalledWith(7);
    expect(context.player.playing).toBe(false);
    expect(context.player.play).toHaveBeenCalledOnce();
  });

  it("does not overwrite Reader scriptureRepeatMode when playing and looping a daily passage (P6)", async () => {
    context.state.scriptureRepeatMode = "chapter";
    const single = { bookId: "john", chapter: 5, verse: 3 };
    renderProvider(single, true);

    hookResult.passage?.toggleRepeat();
    renderProvider(single);
    hookResult.passage?.toggle();
    await vi.waitFor(() => expect(context.player.play).toHaveBeenCalledOnce());
    renderProvider(single);

    expect(context.setScriptureRepeatMode).not.toHaveBeenCalled();
    expect(context.state.scriptureRepeatMode).toBe("chapter");

    // Reader chapter playback afterwards still uses saved scriptureRepeatMode ("chapter")
    const playQueueSpy = vi.spyOn(AudioSession.prototype, "playQueue");
    audio.playQueue([baseTrackEn], 0);
    expect(playQueueSpy).toHaveBeenCalledWith(
      [baseTrackEn],
      0,
      "chapter",
      undefined,
    );
  });

  it("keeps existing playback untouched when toggling an unavailable passage (P7)", async () => {
    context.recordingByLocale.en = {
      ...baseRecording,
      missingVerses: [{ verse: 3, reason: "not-narrated-in-source" }],
    };
    const single = { bookId: "john", chapter: 5, verse: 3 };
    renderProvider(single, true);

    expect(hookResult.passage?.unavailableReason).toBeTruthy();
    const playQueueSpy = vi.spyOn(AudioSession.prototype, "playQueue");
    hookResult.passage?.toggle();
    hookResult.passage?.toggleRepeat();
    expect(playQueueSpy).not.toHaveBeenCalled();
  });

  it("pauses old Chinese passage audio and shows not-playing when switching primaryLocale to English (P8 / C6)", async () => {
    context.state.primaryLocale = "zh";
    const single = { bookId: "john", chapter: 5, verse: 3 };
    renderProvider(single, true);

    hookResult.passage?.toggle();
    await vi.waitFor(() => expect(context.player.play).toHaveBeenCalledOnce());
    renderProvider(single);
    expect(hookResult.passage?.loaded).toBe(true);
    expect(hookResult.passage?.playing).toBe(true);

    // Switch primary reading language from zh to en
    context.state.primaryLocale = "en";
    for (const sub of context.subscribers) {
      sub({ primaryLocale: "en" }, { primaryLocale: "zh" });
    }
    await new Promise((r) => setTimeout(r, 10));
    renderProvider(single);

    expect(context.player.playing).toBe(false);
    expect(context.player.play).toHaveBeenCalledOnce();
    expect(hookResult.passage?.loaded).toBe(false);
    expect(hookResult.passage?.playing).toBe(false);
  });

  it("falls back to i18n locale identically when primaryLocale is absent in store (P1)", () => {
    context.locale = "zh";
    (context.state as { primaryLocale?: Locale }).primaryLocale = undefined;
    const single = { bookId: "john", chapter: 5, verse: 3 };
    renderProvider(single, true);
    expect(hookResult.passage?.unavailableReason).toBeNull();
  });
});
