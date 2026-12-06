import { it, expect, vi } from "vitest";
import { AudioSession } from "../src/domain/audio-session";
import type { AudioTrack, RepeatMode } from "../src/domain/models";
const first = {
  id: "john-1-1",
  title: "John 1:1",
  subtitle: "",
  source: { uri: "https://example.test/John1.mp3" },
  kind: "scripture",
  artwork: 1,
  startTime: 4,
  endTime: 10,
  duration: 6,
} satisfies AudioTrack;
const second = {
  ...first,
  id: "john-1-2",
  title: "John 1:2",
  startTime: 10,
  endTime: 16,
};
const clippedFirst = {
  ...first,
  source: { uri: "https://example.test/John1-1.mp3" },
  startTime: undefined,
  endTime: undefined,
  chapterAudio: { source: first.source, startTime: 4, endTime: 10 },
};
const clippedSecond = {
  ...second,
  source: { uri: "https://example.test/John1-2.mp3" },
  startTime: undefined,
  endTime: undefined,
  chapterAudio: { source: first.source, startTime: 11, endTime: 16 },
};
function harness() {
  const port = {
    replace: vi.fn(),
    seekTo: vi.fn().mockResolvedValue(undefined),
    play: vi.fn(),
    pause: vi.fn(),
    configure: vi.fn(),
    currentTime: 0,
  };
  const changed = vi.fn(),
    error = vi.fn();
  return {
    port,
    changed,
    error,
    session: new AudioSession(port, changed, error),
  };
}
it.each(["playing", "paused", "interrupted"] as const)(
  "changes hymn repeat modes in place while %s without pausing or seeking",
  async (state) => {
    const { port, changed, error } = harness();
    const resolve = vi.fn(async (source: AudioTrack["source"]) => source);
    const session = new AudioSession(port, changed, error, resolve);
    const hymn: AudioTrack = {
      ...first,
      kind: "hymn",
      startTime: undefined,
      endTime: undefined,
      duration: 287,
    };
    await session.playQueue([hymn]);
    port.currentTime = 107;
    if (state === "paused") session.pause();
    if (state === "interrupted")
      await session.onStatus({ currentTime: 107, playing: false });
    vi.clearAllMocks();

    for (const repeat of [
      "verse",
      "chapter",
      "shuffle",
      "off",
      "verse",
      "off",
    ] satisfies RepeatMode[]) {
      session.configure({ repeat });
      await Promise.resolve();
      expect(port.configure).toHaveBeenLastCalledWith({
        volume: 0.8,
        rate: 1,
        loop: repeat === "verse",
      });
      expect(session.isPlaying).toBe(state === "playing");
      expect(session.transitioning).toBe(false);
      expect(port.currentTime).toBe(107);
    }
    expect(port.pause).not.toHaveBeenCalled();
    expect(port.seekTo).not.toHaveBeenCalled();
    expect(port.play).not.toHaveBeenCalled();
    expect(port.replace).not.toHaveBeenCalled();
    expect(resolve).not.toHaveBeenCalled();
    expect(changed).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  },
);

const hymns: AudioTrack[] = Array.from({ length: 5 }, (_, index) => ({
  id: `hymn-${index}`,
  title: `Hymn ${index}`,
  subtitle: "",
  source: { uri: `https://example.test/hymn-${index}.mp3` },
  kind: "hymn",
  artwork: 1,
  duration: 90,
}));
const hymnEnd = { currentTime: 90, playing: false, didJustFinish: true };

it("shuffles the whole hymn queue before repeating, across skips and song endings", async () => {
  const { session } = harness();
  await session.playQueue(hymns, hymns.length - 1);
  session.configure({ repeat: "shuffle" });

  const heard = [session.track];
  for (let i = 1; i < hymns.length * 2; i++) {
    if (i % 2 === 0) await session.next();
    else await session.onStatus(hymnEnd);
    expect(session.track).not.toBe(heard.at(-1));
    heard.push(session.track);
  }
  expect(new Set(heard.slice(0, hymns.length))).toEqual(new Set(hymns));
  expect(new Set(heard.slice(hymns.length))).toEqual(new Set(hymns));
  expect(session.queue).toEqual(hymns);
  expect(session.isPlaying).toBe(true);
});

it("returns to the previously played hymn across shuffle rounds and follows the same order forward", async () => {
  const { session } = harness();
  await session.playQueue(hymns, 0, "shuffle");
  for (let i = 1; i < hymns.length; i++) await session.next();
  const lastInRound = session.track;
  await session.onStatus(hymnEnd);
  const firstInNextRound = session.track;
  await session.previous();
  expect(session.track).toBe(lastInRound);
  await session.next();
  expect(session.track).toBe(firstInNextRound);
});

it("loops a one-song shuffle queue at EOF without skipping on next", async () => {
  const { session, port } = harness();
  await session.playQueue([hymns[0]], 0, "shuffle");
  await session.next();
  expect(port.seekTo).toHaveBeenCalledTimes(1);
  await session.onStatus(hymnEnd);
  expect(port.seekTo).toHaveBeenCalledTimes(2);
  expect(port.seekTo).toHaveBeenLastCalledWith(0);
  expect(session.isPlaying).toBe(true);
});

it("starts a fresh shuffle order when the listener selects a different queue", async () => {
  const { session } = harness();
  await session.playQueue(hymns, 0, "shuffle");
  await session.next();
  const newQueue = hymns.slice(2, 4);
  await session.playQueue(newQueue, 1);
  await session.next();
  expect(session.track).toBe(newQueue[0]);
  await session.previous();
  expect(session.track).toBe(newQueue[1]);
});

it.each(["chapter", "narration"] as const)(
  "reloads failed audio at the current verse position after switching %s",
  async (switching) => {
    const { port, changed, error } = harness();
    const resolve = vi.fn(async (source: AudioTrack["source"]) => source);
    const session = new AudioSession(port, changed, error, resolve);
    await session.playQueue([
      {
        ...first,
        bookId: switching === "chapter" ? "leviticus" : "psalms",
        chapter: 1,
        verse: 1,
        locale: "zh",
      },
    ]);
    const psalm = {
      ...first,
      id: "psalms-1-1",
      bookId: "psalms",
      chapter: 1,
      verse: 1,
      locale: "en",
      source: { uri: "https://example.test/Psalms1.mp3" },
    } satisfies AudioTrack;
    if (switching === "chapter") await session.playQueue([psalm]);
    else expect(await session.switchNarration([psalm])).toBe(true);
    await session.onStatus({
      currentTime: 6,
      playing: false,
      error: "Source error",
    });
    expect(session.isPlaying).toBe(false);
    await session.resume();
    expect(resolve).toHaveBeenCalledTimes(3);
    expect(port.replace).toHaveBeenLastCalledWith(psalm.source);
    expect(port.replace).toHaveBeenCalledTimes(3);
    expect(port.seekTo).toHaveBeenLastCalledWith(6);
    expect(session.track).toEqual(psalm);
    expect(session.isPlaying).toBe(true);
    expect(error).toHaveBeenCalledExactlyOnceWith("Source error");
  },
);

it("reloads audio after the native play command throws", async () => {
  const { port, session, error } = harness();
  port.play.mockImplementationOnce(() => {
    throw new Error("Player unavailable");
  });
  await session.playQueue([first]);
  expect(error).toHaveBeenCalledExactlyOnceWith("Player unavailable");
  await session.resume();
  expect(port.replace).toHaveBeenCalledTimes(2);
  expect(port.seekTo).toHaveBeenCalledTimes(2);
  expect(session.isPlaying).toBe(true);
});

it("starts a paused hymn at a selected lyric without replacing the audio, including after EOF", async () => {
  const { session, port } = harness();
  const hymn: AudioTrack = {
    ...first,
    kind: "hymn",
    startTime: undefined,
    endTime: undefined,
    duration: 90,
  };
  await session.playQueue([hymn]);
  session.pause();
  await session.playFrom(25);
  expect(port.seekTo).toHaveBeenLastCalledWith(25);
  expect(session.isPlaying).toBe(true);
  expect(port.replace).toHaveBeenCalledTimes(1);
  await session.onStatus({
    currentTime: 90,
    playing: false,
    didJustFinish: true,
  });
  await session.playFrom(12);
  expect(port.seekTo).toHaveBeenLastCalledWith(12);
  expect(session.isPlaying).toBe(true);
  expect(port.replace).toHaveBeenCalledTimes(1);
});

it("does not restart a lyric jump after the user pauses during the seek", async () => {
  const { session, port } = harness();
  await session.playQueue([{ ...first, kind: "hymn" }]);
  let finish!: () => void;
  port.seekTo.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const jump = session.playFrom(2);
  session.pause();
  finish();
  await jump;
  expect(session.isPlaying).toBe(false);
  expect(port.play).toHaveBeenCalledTimes(1);
});
const englishVerse = {
  ...clippedFirst,
  bookId: "john",
  chapter: 1,
  verse: 1,
  locale: "en",
} satisfies AudioTrack;
const chineseVerse = {
  ...englishVerse,
  id: "john-1-1-zh",
  locale: "zh",
  source: { uri: "https://example.test/zh-1.mp3" },
  chapterAudio: {
    source: { uri: "https://example.test/zh.mp3" },
    startTime: 8,
    endTime: 20,
  },
} satisfies AudioTrack;

it("switches narration at the same verse and preserves speed, volume and native looping", async () => {
  const { session, port } = harness();
  session.configure({ repeat: "verse", rate: 1.5, volume: 0.4 });
  await session.playQueue([englishVerse]);
  expect(await session.switchNarration([chineseVerse])).toBe(true);
  expect(session.track).toEqual(chineseVerse);
  expect(port.replace).toHaveBeenLastCalledWith(
    chineseVerse.chapterAudio.source,
  );
  expect(port.seekTo).toHaveBeenLastCalledWith(8);
  expect(port.configure).toHaveBeenLastCalledWith({
    loop: false,
    rate: 1.5,
    volume: 0.4,
  });
  expect(port.play).toHaveBeenCalledTimes(2);
});

it("keeps narration paused while switching language and resumes the selected recording", async () => {
  const { session, port } = harness();
  await session.playQueue([englishVerse]);
  session.pause();
  await session.switchNarration([chineseVerse]);
  expect(port.seekTo).toHaveBeenLastCalledWith(8);
  expect(port.play).toHaveBeenCalledTimes(1);
  await session.resume();
  expect(port.play).toHaveBeenCalledTimes(2);
});

it("matches a source verse inside a merged target recording", async () => {
  const { session } = harness();
  await session.playQueue([{ ...englishVerse, verse: 2 }]);
  const merged = { ...chineseVerse, coveredVerses: [1, 2] };
  expect(await session.switchNarration([merged])).toBe(true);
  expect(session.track).toEqual(merged);
});

it.each([
  { target: [] },
  { target: [{ ...chineseVerse, verse: 3 }] },
  { target: [{ ...chineseVerse, verse: undefined }] },
])(
  "clears the old language when the same verse cannot be located in $target",
  async ({ target }) => {
    const { session, port, changed } = harness();
    await session.playQueue([englishVerse]);
    expect(await session.switchNarration(target)).toBe(false);
    expect(session.track).toBeNull();
    expect(changed).toHaveBeenLastCalledWith([], 0);
    await session.resume();
    expect(port.play).toHaveBeenCalledTimes(1);
  },
);

it("does not interrupt hymns when the primary reading language changes", async () => {
  const { session, port } = harness();
  const hymn = { ...first, kind: "hymn" } satisfies AudioTrack;
  await session.playQueue([hymn]);
  await session.switchNarration([chineseVerse]);
  expect(session.track).toEqual(hymn);
  expect(port.pause).toHaveBeenCalledTimes(1);
});

it("a rapid language switch cannot restart the obsolete recording", async () => {
  const { session, port } = harness();
  await session.playQueue([englishVerse]);
  let finish!: () => void;
  port.seekTo.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const pending = session.switchNarration([chineseVerse]);
  await session.switchNarration([englishVerse]);
  finish();
  await pending;
  expect(session.track).toEqual(englishVerse);
  expect(port.play).toHaveBeenCalledTimes(2);
});
it("reuses the same local chapter across repeat and rate changes", async () => {
  const { port, changed, error } = harness();
  const resolve = vi.fn(async (source: AudioTrack["source"]) =>
    typeof source === "number"
      ? source
      : { uri: "file:///local/" + source.uri.split("/").pop() },
  );
  const session = new AudioSession(port, changed, error, resolve);
  await session.playQueue([clippedFirst, clippedSecond]);
  expect(port.replace).toHaveBeenLastCalledWith({
    uri: "file:///local/John1.mp3",
  });
  session.configure({ rate: 1.5 });
  expect(port.replace).toHaveBeenCalledTimes(1);
  session.configure({ repeat: "verse" });
  await vi.waitFor(() =>
    expect(port.replace).toHaveBeenLastCalledWith({
      uri: "file:///local/John1.mp3",
    }),
  );
  expect(port.replace).toHaveBeenCalledOnce();
  expect(error).not.toHaveBeenCalled();
});
it("ignores a local-source lookup that finishes after playback was paused", async () => {
  const { port, changed, error } = harness();
  let finish!: (source: AudioTrack["source"]) => void;
  const session = new AudioSession(
    port,
    changed,
    error,
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const pending = session.playQueue([first]);
  session.pause();
  finish({ uri: "file:///local.mp3" });
  await pending;
  expect(port.play).not.toHaveBeenCalled();
  expect(port.replace).not.toHaveBeenCalled();
});
it("keeps offline chapter narration continuous across verse gaps without extra seeks", async () => {
  const { port, changed, error } = harness();
  const session = new AudioSession(port, changed, error, async () => ({
    uri: "file:///chapter.mp3",
  }));
  await session.playQueue([clippedFirst, clippedSecond]);
  await session.onStatus({ currentTime: 10.5, playing: true });
  expect(session.index).toBe(0);
  await session.onStatus({ currentTime: 11.1, playing: true });
  expect(session.index).toBe(1);
  expect(port.seekTo).toHaveBeenCalledTimes(1);
  expect(port.play).toHaveBeenCalledTimes(1);
  expect(session.playbackTrack?.source).toEqual({ uri: "file:///chapter.mp3" });
});
it("uses the latest repeat mode when a local lookup is still pending", async () => {
  const { port, changed, error } = harness();
  let finish!: (source: AudioTrack["source"]) => void;
  const resolver = vi
    .fn()
    .mockResolvedValueOnce({ uri: "file:///chapter.mp3" })
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValue({ uri: "file:///chapter.mp3" });
  const session = new AudioSession(port, changed, error, resolver);
  await session.playQueue([clippedFirst, clippedSecond]);
  port.currentTime = 6;
  session.configure({ repeat: "verse" });
  session.configure({ repeat: "off" });
  finish({ uri: "file:///verse.mp3" });
  await Promise.resolve();
  await Promise.resolve();
  expect(port.replace).toHaveBeenLastCalledWith({ uri: "file:///chapter.mp3" });
  expect(session.playbackTrack?.source).toEqual({ uri: "file:///chapter.mp3" });
});
it("resolves the selected source again when resuming a paused pending lookup", async () => {
  const { port, changed, error } = harness();
  const finishes: ((source: AudioTrack["source"]) => void)[] = [];
  const session = new AudioSession(
    port,
    changed,
    error,
    () =>
      new Promise((resolve) => {
        finishes.push(resolve);
      }),
  );
  const firstSelection = session.playQueue([first]);
  session.pause();
  const resumed = session.resume();
  finishes[0]({ uri: "file:///obsolete.mp3" });
  await firstSelection;
  expect(port.play).not.toHaveBeenCalled();
  expect(finishes).toHaveLength(2);
  finishes[1]({ uri: "file:///current.mp3" });
  await resumed;
  expect(port.replace).toHaveBeenLastCalledWith({ uri: "file:///current.mp3" });
  expect(port.play).toHaveBeenCalledOnce();
});
it("seeks to the verse before playing and reapplies settings", async () => {
  const { port, session } = harness();
  session.configure({ volume: 0.2 });
  await session.playQueue([first, second]);
  expect(port.seekTo).toHaveBeenCalledWith(4);
  expect(port.play).toHaveBeenCalledOnce();
  expect(port.configure).toHaveBeenLastCalledWith({
    volume: 0.2,
    rate: 1,
    loop: false,
  });
});
it("next verse reuses the chapter MP3 and seeks to its start", async () => {
  const { port, session } = harness();
  await session.playQueue([first, second]);
  await session.next();
  expect(port.replace).toHaveBeenCalledTimes(1);
  expect(port.seekTo).toHaveBeenLastCalledWith(10);
});
it("verse repeat seeks within the MP3 at the end boundary", async () => {
  const { port, session } = harness();
  session.configure({ repeat: "verse" });
  await session.playQueue([first, second]);
  await session.onStatus({ currentTime: 10, playing: true });
  expect(session.index).toBe(0);
  expect(port.seekTo).toHaveBeenLastCalledWith(4);
});
it("loops an isolated verse natively without a delayed JavaScript seek", async () => {
  const { port, session } = harness();
  const isolated = {
    ...first,
    source: { uri: "https://example.test/Psalm23-4.mp3" },
    startTime: undefined,
    endTime: undefined,
    duration: 11.899,
  };
  session.configure({ repeat: "verse" });
  await session.playQueue([isolated]);
  expect(port.configure).toHaveBeenLastCalledWith({
    volume: 0.8,
    rate: 1,
    loop: true,
  });
  await session.onStatus({
    currentTime: isolated.duration,
    playing: true,
    didJustFinish: true,
  });
  expect(port.seekTo).toHaveBeenCalledTimes(1);
  expect(port.pause).toHaveBeenCalledTimes(1);
});
it("a paused or stale status cannot advance the queue", async () => {
  const { session } = harness();
  await session.playQueue([first, second]);
  await session.onStatus({ currentTime: 10, playing: false });
  expect(session.index).toBe(0);
});
it("chapter repeat waits for the original recording to end before returning to its start", async () => {
  const { port, session } = harness();
  session.configure({ repeat: "chapter" });
  await session.playQueue([first, second], 1);
  await session.onStatus({ currentTime: 16, playing: true });
  expect(session.index).toBe(1);
  expect(port.seekTo).toHaveBeenCalledExactlyOnceWith(10);
  await session.onStatus({
    currentTime: 18,
    playing: false,
    didJustFinish: true,
  });
  expect(session.index).toBe(0);
  expect(port.seekTo).toHaveBeenLastCalledWith(0);
});
it("late seeks cannot restart an obsolete playback request", async () => {
  const { port, session } = harness();
  let resolve!: () => void;
  port.seekTo.mockImplementationOnce(
    () =>
      new Promise<void>((r) => {
        resolve = r;
      }),
  );
  const pending = session.playQueue([first, second]);
  await session.playQueue([first, second], 1);
  resolve();
  await pending;
  expect(port.play).toHaveBeenCalledTimes(1);
  expect(session.index).toBe(1);
});
it("progress seeking is relative to the active verse and clamped", async () => {
  const { port, session } = harness();
  await session.playQueue([first, second]);
  await session.seek(2);
  expect(port.seekTo).toHaveBeenLastCalledWith(6);
  await session.seek(99);
  expect(port.seekTo).toHaveBeenLastCalledWith(10);
});
it("continuous chapter playback crosses verse boundaries without interrupting the recording", async () => {
  const { port, session } = harness();
  await session.playQueue([first, second]);
  await session.onStatus({ currentTime: 10.1, playing: true });
  expect(session.index).toBe(1);
  expect(port.seekTo).toHaveBeenCalledTimes(1);
  expect(port.pause).toHaveBeenCalledTimes(1);
});
it("streams the original chapter across isolated verse boundaries without reloading or seeking", async () => {
  const { port, session } = harness();
  await session.playQueue([clippedFirst, clippedSecond]);
  expect(port.replace).toHaveBeenCalledExactlyOnceWith(first.source);
  expect(port.seekTo).toHaveBeenCalledExactlyOnceWith(4);
  await session.onStatus({ currentTime: 10.5, playing: true });
  expect(session.index).toBe(0);
  await session.onStatus({ currentTime: 11.1, playing: true });
  expect(session.index).toBe(1);
  expect(port.replace).toHaveBeenCalledTimes(1);
  expect(port.seekTo).toHaveBeenCalledTimes(1);
  expect(port.pause).toHaveBeenCalledTimes(1);
  expect(port.play).toHaveBeenCalledTimes(1);
});
it("switches between chapter streaming and native verse looping at the same spoken position", async () => {
  const { port, session } = harness();
  await session.playQueue([clippedFirst, clippedSecond]);
  port.currentTime = 5.5;
  session.configure({ repeat: "verse" });
  await Promise.resolve();
  expect(port.replace).toHaveBeenCalledExactlyOnceWith(first.source);
  expect(port.seekTo).toHaveBeenLastCalledWith(5.5);
  expect(port.configure).toHaveBeenLastCalledWith({
    volume: 0.8,
    rate: 1,
    loop: false,
  });
  port.currentTime = 5.5;
  session.configure({ repeat: "off" });
  await Promise.resolve();
  expect(port.replace).toHaveBeenLastCalledWith(first.source);
  expect(port.seekTo).toHaveBeenLastCalledWith(5.5);
  expect(port.configure).toHaveBeenLastCalledWith({
    volume: 0.8,
    rate: 1,
    loop: false,
  });
});
it("preserves pause when changing between verse looping and chapter playback", async () => {
  const { port, session } = harness();
  await session.playQueue([clippedFirst, clippedSecond]);
  session.pause();
  port.currentTime = 6;
  session.configure({ repeat: "verse" });
  await Promise.resolve();
  expect(port.seekTo).toHaveBeenLastCalledWith(6);
  expect(port.play).toHaveBeenCalledTimes(1);
});
it("resumes the original recording during its natural breath without restarting the verse", async () => {
  const { port, session } = harness();
  await session.playQueue([clippedFirst, clippedSecond]);
  port.currentTime = 10.5;
  session.pause();
  await session.resume();
  expect(port.seekTo).toHaveBeenCalledTimes(1);
  expect(port.play).toHaveBeenCalledTimes(2);
});
it("does not restart audio after a native interruption when changing repeat mode", async () => {
  const { port, session } = harness();
  await session.playQueue([clippedFirst, clippedSecond]);
  port.currentTime = 6;
  await session.onStatus({ currentTime: 6, playing: false });
  session.configure({ repeat: "verse" });
  await Promise.resolve();
  expect(port.play).toHaveBeenCalledTimes(1);
});
it("queued playing statuses cannot undo an explicit pause", async () => {
  const { port, session } = harness();
  session.configure({ repeat: "verse" });
  await session.playQueue([first, second]);
  session.pause();
  await session.onStatus({ currentTime: 10, playing: true });
  expect(port.play).toHaveBeenCalledTimes(1);
});
it("unbounded recordings rewind on resume after finishing", async () => {
  const { port, session } = harness();
  const hymn = {
    ...first,
    kind: "hymn",
    startTime: undefined,
    endTime: undefined,
    duration: 6,
  } as AudioTrack;
  await session.playQueue([hymn]);
  await session.onStatus({
    currentTime: 6,
    playing: false,
    didJustFinish: true,
  });
  await session.resume();
  expect(port.seekTo).toHaveBeenCalledTimes(2);
  expect(port.seekTo).toHaveBeenLastCalledWith(0);
});
const threeVerses = [0, 1, 2].map((index) => ({
  ...first,
  id: `verse-${index}`,
  startTime: index * 10,
  endTime: (index + 1) * 10,
}));
it("catches up across multiple verse boundaries after a delayed status without seeking", async () => {
  const { port, session } = harness();
  await session.playQueue(threeVerses);
  await session.onStatus({ currentTime: 25, playing: true });
  expect(session.index).toBe(2);
  expect(port.seekTo).toHaveBeenCalledTimes(1);
  expect(port.pause).toHaveBeenCalledTimes(1);
});
it("stops at chapter EOF after a delayed completion without replaying earlier verses", async () => {
  const { port, session } = harness();
  await session.playQueue(threeVerses);
  await session.onStatus({
    currentTime: 30,
    playing: false,
    didJustFinish: true,
  });
  expect(session.index).toBe(2);
  expect(port.seekTo).toHaveBeenCalledTimes(1);
  expect(port.play).toHaveBeenCalledTimes(1);
});
it("repeats from the first verse at chapter EOF after a delayed completion", async () => {
  const { port, session } = harness();
  session.configure({ repeat: "chapter" });
  await session.playQueue(threeVerses);
  await session.onStatus({
    currentTime: 30,
    playing: false,
    didJustFinish: true,
  });
  expect(session.index).toBe(0);
  expect(port.seekTo).toHaveBeenLastCalledWith(0);
});
it("preserves the spoken position during rapid repeat changes with a pending source seek", async () => {
  const { port, session } = harness();
  await session.playQueue([clippedFirst, clippedSecond]);
  port.currentTime = 6;
  let complete!: () => void;
  port.replace.mockImplementation(() => {
    port.currentTime = 0;
  });
  port.seekTo.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        complete = resolve;
      }),
  );
  session.configure({ repeat: "verse" });
  session.configure({ repeat: "off" });
  await Promise.resolve();
  expect(port.seekTo).toHaveBeenLastCalledWith(6);
  complete();
  await Promise.resolve();
  expect(port.play).toHaveBeenCalledTimes(2);
});

it("streams a partial chapter past missing verse numbers without reloading, seeking or highlighting them", async () => {
  const { recordingAudioItems } = await import("../src/domain/scripture-audio");
  const tracks: AudioTrack[] = recordingAudioItems({
    alignmentStatus: "partial",
    path: "/chapter.mp3",
    duration: 20,
    segments: [],
    missingVerses: [{ verse: 2, reason: "not-narrated-in-source" }],
    verseFiles: [
      { verse: 1, path: "/1.mp3", duration: 8, sourceStart: 1, sourceEnd: 9 },
      { verse: 3, path: "/3.mp3", duration: 9, sourceStart: 10, sourceEnd: 19 },
    ],
  }).map((item) => ({
    ...englishVerse,
    id: `verse-${item.verse}`,
    verse: item.verse,
    source: { uri: item.path },
    duration: item.duration,
    chapterAudio: { source: { uri: "/chapter.mp3" }, ...item.chapterRange! },
  }));
  const { session, port, changed } = harness();
  await session.playQueue(tracks);
  await session.onStatus({ currentTime: 10.2, playing: true });
  expect(session.track?.verse).toBe(3);
  expect(
    changed.mock.calls.map(([queue, index]) => queue[index]?.verse),
  ).toEqual([1, 3]);
  expect(port.replace).toHaveBeenCalledExactlyOnceWith({ uri: "/chapter.mp3" });
  expect(port.seekTo).toHaveBeenCalledExactlyOnceWith(1);
  expect(port.play).toHaveBeenCalledOnce();
});

it('restores a queue paused at its logical position', async () => {
  const { session, port } = harness();
  await session.restoreQueue([first, second], 1, 2);
  expect(session.track).toBe(second);
  expect(port.seekTo).toHaveBeenLastCalledWith(12);
  expect(port.play).not.toHaveBeenCalled();
  expect(session.isPlaying).toBe(false);
});
it('a pending restore cannot replace newer user playback', async () => {
  const { port, changed, error } = harness();
  let release!: (source: AudioTrack['source']) => void;
  const session = new AudioSession(port, changed, error, (source) => source === first.source ? new Promise(resolve => { release = resolve; }) : Promise.resolve(source));
  const restore = session.restoreQueue([first], 0, 2);
  const newer = { ...second, source: { uri: 'new.mp3' } };
  await session.playQueue([newer]);
  release(first.source);
  await restore;
  expect(session.track).toBe(newer);
  expect(port.replace).toHaveBeenCalledExactlyOnceWith(newer.source);
});

it('checkpoint position reads the logical clock without interrupting playback', async () => {
  const { session, port } = harness();
  await session.playQueue([first]);
  port.currentTime = 7.5;
  vi.clearAllMocks();
  expect(session.position).toBe(3.5);
  expect(session.isPlaying).toBe(true);
  expect(port.pause).not.toHaveBeenCalled();
  expect(port.seekTo).not.toHaveBeenCalled();
  expect(port.replace).not.toHaveBeenCalled();
});

const dailyPassage = [first, second].map((track, index) => ({
  ...track,
  verse: index + 1,
  scripturePassage: { verse: 1, endVerse: 2 },
}));

it("stops daily passage at its last verified boundary without continuing the chapter", async () => {
  const { port, changed, error } = harness();
  const continueQueue = vi.fn(() => [first]);
  const session = new AudioSession(port, changed, error, undefined, continueQueue);
  await session.playQueue(dailyPassage, 0, "chapter");
  await session.onStatus({ currentTime: 10.2, playing: true });
  expect(session.index).toBe(1);
  expect(port.seekTo).toHaveBeenCalledExactlyOnceWith(4);
  await session.onStatus({ currentTime: 16, playing: true });
  expect(session.isPlaying).toBe(false);
  expect(continueQueue).not.toHaveBeenCalled();
  await session.resume();
  expect(session.index).toBe(0);
  expect(port.seekTo).toHaveBeenLastCalledWith(4);
});

it("uses an engine stop boundary, then loops only the current verse without resuming a pause", async () => {
  const { port, changed, error } = harness();
  const setLoopRange = vi.fn(async () => {});
  const nativePort = Object.assign(port, { handlesLoopRange: true, handlesStopRange: true, setLoopRange });
  const session = new AudioSession(nativePort, changed, error);
  await session.playQueue(dailyPassage, 1);
  expect(setLoopRange).toHaveBeenLastCalledWith({ startTime: 4, endTime: 16, repeat: false });
  await session.onStatus({ currentTime: 15.99, playing: true });
  expect(session.isPlaying).toBe(true);
  await session.onStatus({ currentTime: 16, playing: false, didJustFinish: true });
  expect(session.isPlaying).toBe(false);
  await session.playQueue(dailyPassage, 1);
  session.pause();
  nativePort.currentTime = 12;
  const playCount = port.play.mock.calls.length;
  session.configure({ repeat: "verse" });
  await vi.waitFor(() => expect(port.seekTo).toHaveBeenLastCalledWith(12));
  expect(setLoopRange).toHaveBeenLastCalledWith({ startTime: 10, endTime: 16 });
  expect(port.play).toHaveBeenCalledTimes(playCount);
  expect(session.isPlaying).toBe(false);
});

it("continues to the next chapter when EOF arrives with a lagging or reset clock before the last verse", async () => {
  const { port, changed, error } = harness();
  const nextChapter: AudioTrack[] = [
    {
      ...first,
      id: "john-2-1",
      title: "John 2:1",
      bookId: "john",
      chapter: 2,
      verse: 1,
      locale: "en",
      source: { uri: "https://example.test/John2.mp3" },
    },
  ];
  const continueQueue = vi.fn(() => nextChapter);
  const session = new AudioSession(port, changed, error, undefined, continueQueue);
  const chapterOne = threeVerses.map((item, index) => ({
    ...item,
    bookId: "john",
    chapter: 1,
    verse: index + 1,
    locale: "en" as const,
  }));
  await session.playQueue(chapterOne, 0);
  await session.onStatus({
    currentTime: 0,
    playing: false,
    didJustFinish: true,
  });
  expect(continueQueue).toHaveBeenCalledOnce();
  expect(session.track?.id).toBe("john-2-1");
  expect(port.replace).toHaveBeenLastCalledWith(nextChapter[0].source);
  expect(port.play).toHaveBeenCalledTimes(2);
});
