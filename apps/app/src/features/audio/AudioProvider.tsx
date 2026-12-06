import { resolveCompatibleAudioSource } from "../../data/update-compatibility";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
  type PropsWithChildren,
} from "react";
import { AppState, Platform } from "react-native";
import { Asset } from "expo-asset";
import {
  useAudioPlayer,
  useAudioPlayerStatus,
  setAudioModeAsync,
  type AudioMetadata,
} from "expo-audio";
import type { AudioTrack, RepeatMode } from "../../domain/models";
import {
  sanitizeHymnPlaybackSource,
  type HymnPlaybackSource,
} from "../../domain/music-library";
import {
  AudioSession,
  trackPosition,
  trackDuration,
} from "../../domain/audio-session";
import { flushAppStorage, useAppStore } from "../../state/app-store";
import { chapterTracks } from "./catalog";
import { useHymnCatalog } from "./useHymns";
import { createUpdateArtifactPort } from "../../data/update-artifact";
import { playbackCheckpointStorage } from "../../data/playback-checkpoint-storage";
import {
  createPlaybackCheckpoint,
  restorePlaybackCheckpoint,
} from "../../domain/playback-checkpoint";
import { bibleRepository } from "../../data/bible-repository";
import { adjacentChapter } from "../../domain/reading";
import { getChapterRecording } from "../../data/audio-repository";
import { isVerseMissing } from "../../domain/scripture-audio";
import { createRangePlayback } from "./create-range-playback";
import { resourceServerUrl } from "../../config/resources";
import { englishVersion } from "../../data/resource-info";
import { downloadManager } from "../../data/offline-audio-runtime";
import { canSkipNext, effectiveRepeatMode } from "../../domain/playback";
import { activeLyricIndex, parseLyrics } from "../../domain/lyrics";
import { resolveScripturePlayback } from "./scripture-playback";

type PassageRepeat = "off" | "verse";

// expo-audio's native patch routes system transport commands to our logical
// queue while its single player continues to own the original chapter audio.
type RemoteTrackPlayer = ReturnType<typeof useAudioPlayer> & {
  addListener(
    event: "remoteTrackChange",
    listener: (event: { direction: "next" | "previous" }) => void,
  ): { remove(): void };
};

type AudioContextValue = {
  prepareForUpdate: () => Promise<void>;
  pauseForVideo: () => void;
  track: AudioTrack | null;
  playing: boolean;
  buffering: boolean;
  repeat: RepeatMode;
  passageRepeat: PassageRepeat;
  rate: number;
  volume: number;
  queue: AudioTrack[];
  index: number;
  queueSource: HymnPlaybackSource | null;
  playQueue: (
    tracks: AudioTrack[],
    index?: number,
    repeat?: RepeatMode,
    startPosition?: number,
    source?: HymnPlaybackSource | null,
  ) => void;
  toggle: () => void;
  seek: (time: number) => void;
  playFrom: (time: number) => void;
  next: () => void;
  previous: () => void;
  setRepeat: (mode: RepeatMode, kind?: AudioTrack["kind"]) => void;
  setPassageRepeat: (mode: PassageRepeat) => void;
  setRate: (rate: number) => void;
  setVolume: (volume: number) => void;
};
const AudioContext = createContext<AudioContextValue | null>(null);
const AudioClockContext = createContext<{
  player: ReturnType<typeof useAudioPlayer>;
  playback: ReturnType<typeof createRangePlayback>;
  session: AudioSession;
} | null>(null);

function saveRepeatPreference(kind: AudioTrack["kind"], mode: RepeatMode) {
  const state = useAppStore.getState();
  if (kind === "scripture")
    state.setScriptureRepeatMode(mode === "shuffle" ? "off" : mode);
  else state.setRepeatMode(mode);
}

export function AudioProvider({ children }: PropsWithChildren) {
  const player = useAudioPlayer(null, {
    updateInterval: 100,
    keepAudioSessionActive: true,
  });
  const status = useAudioPlayerStatus(player);
  const [{ queue, index }, setSelection] = useState<{
    queue: AudioTrack[];
    index: number;
  }>({ queue: [], index: 0 });
  const [queueSource, setQueueSource] = useState<HymnPlaybackSource | null>(
    null,
  );
  const queueSourceRef = useRef<HymnPlaybackSource | null>(null);
  const track = queue[index] ?? null;
  const [passageRepeat, setPassageRepeatState] = useState<PassageRepeat>("off");
  const savedRepeat = useAppStore((s) =>
    track?.kind === "scripture" ? s.scriptureRepeatMode : s.repeatMode,
  );
  const preferredRepeat = track?.scripturePassage ? passageRepeat : savedRepeat;
  const repeat = effectiveRepeatMode(track, preferredRepeat);
  const [rate, setRate] = useState(1),
    [volume, setVolume] = useState(0.8);
  const rateRef = useRef(rate);
  const volumeRef = useRef(volume);
  useEffect(() => {
    rateRef.current = rate;
    volumeRef.current = volume;
  }, [rate, volume]);
  const notify = useAppStore((s) => s.notify);
  const rememberHymn = useAppStore((s) => s.rememberHymn);
  const playback = useMemo(() => createRangePlayback(player), [player]);
  const session = useMemo(
    () =>
      new AudioSession(
        playback,
        (tracks, selected) => {
          setSelection({ queue: tracks, index: selected });
        },
        (message) =>
          notify(
            message.includes("Update required")
              ? message
              : message.includes("SelahAudioRanges")
                ? "经节循环需要安装新版 App / Install a new native build for verse looping."
                : "音频加载失败，请确认资源服务已启动 / Audio unavailable. Check the resource server.",
          ),
        (source) =>
          resolveCompatibleAudioSource(source, (candidate) =>
            downloadManager.resolveSource(candidate),
          ),
        (track) => {
          if (!track.bookId || !track.chapter || !track.locale) return [];
          const next = adjacentChapter(
            bibleRepository.listBooks(),
            track.bookId,
            track.chapter,
            1,
          );
          if (!next) return [];
          const tracks = chapterTracks(next.bookId, next.chapter, track.locale);
          if (!tracks.length)
            notify(
              "下一章音频暂不可用，已停止。 / Next chapter audio is unavailable. Playback stopped.",
            );
          return tracks;
        },
        () => setSelection((current) => ({ ...current })),
      ),
    [playback, notify],
  );
  const installed = useMemo(() => createUpdateArtifactPort().installed(), []);
  const hymnCatalog = useHymnCatalog(useAppStore((state) => state.locale));
  const currentHymns = useRef(hymnCatalog.tracks);
  useEffect(() => {
    currentHymns.current = hymnCatalog.tracks;
  }, [hymnCatalog.tracks]);
  const userAction = useRef(0);
  const setPassageRepeat = useCallback(
    (mode: PassageRepeat) => {
      userAction.current++;
      setPassageRepeatState(mode);
      if (session.track?.scripturePassage) session.configure({ repeat: mode });
    },
    [session],
  );
  useEffect(() => {
    if (hymnCatalog.status === "loading") return;
    let cancelled = false;
    const revision = session.revision;
    const action = userAction.current;
    void playbackCheckpointStorage
      .read()
      .then(async (saved) => {
        if (
          cancelled ||
          session.revision !== revision ||
          userAction.current !== action ||
          session.track
        )
          return;
        if (!saved) return;
        const restored = restorePlaybackCheckpoint(
          saved,
          installed.buildNumber,
          (identity) => {
            if (identity.kind === "hymn")
              return (
                currentHymns.current.find(
                  (track) => track.id === identity.id,
                ) ?? null
              );
            try {
              if (identity.scripturePassage) {
                const playback = resolveScripturePlayback(
                  {
                    bookId: identity.bookId!,
                    chapter: identity.chapter!,
                    ...identity.scripturePassage,
                  },
                  identity.locale!,
                  "passage",
                );
                return "tracks" in playback
                  ? (playback.tracks.find((track) => track.id === identity.id) ??
                      null)
                  : null;
              }
              return (
                chapterTracks(
                  identity.bookId!,
                  identity.chapter!,
                  identity.locale!,
                ).find((track) => track.id === identity.id) ?? null
              );
            } catch {
              return null;
            }
          },
        );
        if (restored.status === "unchanged") return;
        if (restored.status !== "ready") {
          await playbackCheckpointStorage.clear();
          if (!cancelled)
            notify(
              "更新前的音频暂不可用，未自动播放 / Previous audio unavailable. Playback has not started.",
            );
          return;
        }
        // All selection and setting changes below happen synchronously before
        // restoreQueue awaits the canonical source; session generations protect
        // user playback that starts while that source is resolving.
        setRate(restored.settings.rate);
        setVolume(restored.settings.volume);
        const restoredTrack = restored.queue[restored.index];
        if (restoredTrack.scripturePassage)
          setPassageRepeatState(
            restored.settings.repeat === "verse" ? "verse" : "off",
          );
        else saveRepeatPreference(restoredTrack.kind, restored.settings.repeat);
        session.configure(restored.settings);
        await session.restoreQueue(
          restored.queue,
          restored.index,
          restored.position,
        );
        await playbackCheckpointStorage.clear();
      })
      .catch(() => {
        if (!cancelled)
          notify(
            "未能恢复更新前的播放位置，未自动播放 / Could not restore playback. Playback has not started.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [
    session,
    installed.buildNumber,
    hymnCatalog.status,
    notify,
  ]);
  const prepareForUpdate = useCallback(async () => {
    if (!session.track) {
      await playbackCheckpointStorage.clear();
      return;
    }
    await playbackCheckpointStorage.write(
      createPlaybackCheckpoint(
        installed.buildNumber,
        session.queue,
        session.index,
        session.position,
        { rate, volume, repeat: preferredRepeat },
      ),
    );
  }, [session, installed.buildNumber, rate, volume, preferredRepeat]);
  useEffect(() => {
    session.configure({ repeat: preferredRepeat });
  }, [session, preferredRepeat]);
  useEffect(
    () =>
      useAppStore.subscribe((state, previous) => {
        if (state.primaryLocale === previous.primaryLocale) return;
        const track = session.track;
        if (
          track?.kind !== "scripture" ||
          track.versePreview ||
          !track.bookId ||
          !track.chapter ||
          track.locale === state.primaryLocale
        )
          return;
        if (track.scripturePassage) {
          session.pause();
          return;
        }
        const tracks = chapterTracks(
          track.bookId,
          track.chapter,
          state.primaryLocale,
        );
        void session.switchNarration(tracks).then((switched) => {
          if (
            switched ||
            useAppStore.getState().primaryLocale !== state.primaryLocale
          )
            return;
          const missing =
            track.verse !== undefined &&
            isVerseMissing(
              getChapterRecording(
                track.bookId!,
                track.chapter!,
                state.primaryLocale,
              ),
              track.verse,
            );
          const unaligned = tracks.length > 0;
          notify(
            missing
              ? "原录音未朗读本节，已暂停。 / This verse is not narrated in the source recording. Playback paused."
              : unaligned
                ? "此语言暂无法定位同一经节，已暂停。可在顶部朗读入口播放整章。 / Cannot locate this verse in the selected language. Use the chapter controls to listen in full."
                : "此语言的本章音频暂不可用，已暂停。 / Chapter audio is unavailable in the selected language. Playback paused.",
          );
        });
      }),
    [session, notify],
  );
  const lastSavedHymnRef = useRef<{ id: string; position: number } | null>(
    null,
  );
  const wasPlayingHymnRef = useRef(false);
  const mediaDurationRef = useRef<{ id: string; duration: number } | null>(
    null,
  );
  const recordHymnPlayback = useCallback(
    (
      positionOverride?: number,
      options?: {
        flush?: boolean;
        force?: boolean;
        mediaDuration?: number;
        repeat?: RepeatMode;
        rate?: number;
        volume?: number;
      },
    ) => {
      const current = session.track;
      if (!current || current.kind !== "hymn") return;
      if (
        positionOverride === undefined &&
        (session.transitioning || session.playbackTrack?.id !== current.id)
      )
        return;
      const rawPosition = positionOverride ?? session.position;
      if (!Number.isFinite(rawPosition) || rawPosition < 0) return;
      const fallbackDuration =
        options?.mediaDuration &&
        Number.isFinite(options.mediaDuration) &&
        options.mediaDuration > 0
          ? options.mediaDuration
          : mediaDurationRef.current?.id === current.id
            ? mediaDurationRef.current.duration
            : 0;
      const duration = trackDuration(current, fallbackDuration);
      const clampedPosition =
        duration > 0 ? Math.min(rawPosition, duration) : rawPosition;
      const previous = lastSavedHymnRef.current;
      if (
        !options?.force &&
        previous &&
        previous.id === current.id &&
        Math.abs(clampedPosition - previous.position) < 1
      )
        return;
      lastSavedHymnRef.current = { id: current.id, position: clampedPosition };
      const queueIds = session.queue
        .filter((item) => item.kind === "hymn")
        .map((item) => item.id);
      const state = useAppStore.getState();
      const source = queueSourceRef.current;
      state.saveLastHymnPlayback?.({
        id: current.id,
        title: current.title,
        position: clampedPosition,
        ...(duration > 0 ? { duration } : {}),
        ...(queueIds.length > 0 ? { queueIds } : {}),
        ...(source ? { source } : {}),
        repeat: options?.repeat ?? state.repeatMode,
        rate: options?.rate ?? rateRef.current,
        volume: options?.volume ?? volumeRef.current,
        updatedAt: Date.now(),
      });
      if (options?.flush) {
        void flushAppStorage?.().catch(() => {});
      }
    },
    [session],
  );
  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: "doNotMixPersistent",
    }).catch(() => notify("音频初始化失败 / Audio initialization failed"));
    const subscription = player.addListener("playbackStatusUpdate", (s) => {
      const mapped = playback.status(s);
      const current = session.track;
      const active = session.playbackTrack;
      const trackingHymn =
        !mapped.error &&
        current?.kind === "hymn" &&
        !session.transitioning &&
        active?.id === current.id;
      if (trackingHymn) {
        if (Number.isFinite(s.duration) && s.duration > 0) {
          mediaDurationRef.current = { id: current.id, duration: s.duration };
        }
        const pos = trackPosition(active, mapped.currentTime);
        if (mapped.didJustFinish) {
          wasPlayingHymnRef.current = false;
          recordHymnPlayback(0, {
            force: true,
            flush: true,
            mediaDuration: s.duration,
          });
        } else if (mapped.playing) {
          wasPlayingHymnRef.current = true;
          recordHymnPlayback(pos, { mediaDuration: s.duration });
        } else if (wasPlayingHymnRef.current) {
          wasPlayingHymnRef.current = false;
          recordHymnPlayback(pos, {
            force: true,
            flush: true,
            mediaDuration: s.duration,
          });
        }
      } else if (!mapped.playing) {
        wasPlayingHymnRef.current = false;
      }
      void session.onStatus(mapped);
    });
    const appStateSubscription = AppState?.addEventListener?.(
      "change",
      (nextState) => {
        if (nextState !== "active") {
          recordHymnPlayback(undefined, { force: true, flush: true });
        }
      },
    );
    return () => {
      recordHymnPlayback(undefined, { force: true, flush: true });
      appStateSubscription?.remove();
      subscription.remove();
      session.dispose();
    };
  }, [player, playback, session, notify, recordHymnPlayback]);
  const playQueue = useCallback(
    (
      tracks: AudioTrack[],
      selected = 0,
      mode?: RepeatMode,
      startPosition?: number,
      source?: HymnPlaybackSource | null,
    ) => {
      const target = tracks[selected];
      if (!target) return;
      if (session.track?.kind === "hymn" && target.kind !== "hymn") {
        wasPlayingHymnRef.current = false;
        recordHymnPlayback(undefined, { force: true, flush: true });
      }
      if (target.kind !== "hymn") {
        queueSourceRef.current = null;
        setQueueSource(null);
      } else if (source !== undefined) {
        const nextSource =
          source === null
            ? null
            : (sanitizeHymnPlaybackSource(source) ?? null);
        queueSourceRef.current = nextSource;
        setQueueSource(nextSource);
      }
      userAction.current++;
      if (mode !== undefined && !target.scripturePassage)
        saveRepeatPreference(target.kind, mode);
      const state = useAppStore.getState();
      const preference = target.scripturePassage
        ? passageRepeat
        : mode ??
          (target.kind === "scripture"
            ? state.scriptureRepeatMode
            : state.repeatMode);
      void session.playQueue(tracks, selected, preference, startPosition);
    },
    [session, recordHymnPlayback, passageRepeat],
  );
  useEffect(() => {
    if (Platform.OS === "web") return;
    const subscription = (player as RemoteTrackPlayer).addListener(
      "remoteTrackChange",
      ({ direction }) => {
        if (direction === "next") void session.next();
        else if (direction === "previous") void session.previous();
      },
    );
    return () => subscription.remove();
  }, [player, session]);
  const setRepeat = useCallback(
    (mode: RepeatMode, kind = session.track?.kind ?? "hymn") => {
      userAction.current++;
      saveRepeatPreference(kind, mode);
      if (session.track?.kind === kind && !session.track.scripturePassage) {
        session.configure({ repeat: mode });
        if (kind === "hymn") {
          recordHymnPlayback(undefined, {
            force: true,
            flush: true,
            repeat: mode,
          });
        }
      }
    },
    [session, recordHymnPlayback],
  );
  const heardHymn =
    track?.kind === "hymn" &&
    track.hymn &&
    status.playing &&
    !session.transitioning &&
    session.playbackTrack?.id === track.id
      ? track
      : null;
  useEffect(() => {
    if (heardHymn) rememberHymn(heardHymn);
  }, [heardHymn, rememberHymn]);
  const lockScreenMetadata = useRef<AudioMetadata | null>(null);
  const lockScreenState = useRef<{ active: boolean; showNextTrack: boolean }>({
    active: false,
    showNextTrack: false,
  });
  const resolvedArtwork = useRef<{ source: unknown; url: string } | null>(null);
  const lyrics = useMemo(
    () => parseLyrics(track?.kind === "hymn" ? track.lyrics : undefined),
    [track?.kind, track?.lyrics],
  );
  const lyricPosition = session.transitioning
    ? session.position
    : trackPosition(track, status.currentTime);
  const lyric = lyrics.timed
    ? lyrics.lines[activeLyricIndex(lyrics.lines, lyricPosition)]?.text
        .trim()
        .replace(/\s*\n\s*/g, " · ")
    : undefined;
  const lockScreenArtist = lyric || "Selah · 息语";
  const hasNext = canSkipNext(index, queue.length, repeat);
  useEffect(() => {
    if (Platform.OS === "web") return;
    if (!track) {
      lockScreenMetadata.current = null;
      lockScreenState.current = { active: false, showNextTrack: false };
      player.setActiveForLockScreen(false);
      return;
    }
    const artworkSource = track.artwork ?? require("../../../assets/icon.png");
    const cachedArtworkUrl =
      resolvedArtwork.current?.source === artworkSource
        ? resolvedArtwork.current.url
        : undefined;
    const metadata: AudioMetadata = {
      title: track.title,
      artist: "Selah · 息语",
      albumTitle:
        track.kind === "hymn"
          ? "Hymns"
          : track.locale === "en"
            ? englishVersion
            : "和合本",
      ...(cachedArtworkUrl ? { artworkUrl: cachedArtworkUrl } : {}),
    };
    lockScreenMetadata.current = metadata;
    const optionsChanged =
      !lockScreenState.current.active ||
      lockScreenState.current.showNextTrack !== hasNext;
    lockScreenState.current = { active: true, showNextTrack: hasNext };
    if (optionsChanged) {
      player.setActiveForLockScreen(true, metadata, {
        showNextTrack: hasNext,
        showPreviousTrack: true,
      });
    } else {
      player.updateLockScreenMetadata(metadata);
    }
    if (cachedArtworkUrl) return;
    let current = true;
    // Native media controls need a readable file URL, not Metro's asset ID.
    void Asset.loadAsync(artworkSource)
      .then(async ([asset]) => {
        if (!asset) return;
        // Release builds resolve Android images to drawable names. Asset.loadAsync
        // considers those downloaded, but native media metadata requires a URL.
        // Preserve Metro's content hash and extension so ExpoAsset busts its
        // cache whenever bundled artwork changes across app updates.
        const uri = asset.localUri ?? asset.uri;
        const readable =
          uri.includes(":") && !uri.startsWith("file:///android_res/");
        const artwork = readable
          ? asset
          : await new Asset({
              name: asset.name ?? "",
              type: asset.type ?? "",
              hash: asset.hash ?? null,
              uri,
            }).downloadAsync();
        const artworkUrl = artwork.localUri ?? artwork.uri;
        if (artworkUrl) {
          resolvedArtwork.current = { source: artworkSource, url: artworkUrl };
        }
        if (current && lockScreenMetadata.current) {
          lockScreenMetadata.current = {
            ...lockScreenMetadata.current,
            artworkUrl,
          };
          player.updateLockScreenMetadata(lockScreenMetadata.current);
        }
      })
      .catch(() => {
        // Artwork is optional; a cache failure must not interrupt playback.
      });
    return () => {
      current = false;
    };
  }, [player, track, hasNext]);
  useEffect(() => {
    if (Platform.OS === "web" || !lockScreenMetadata.current) return;
    if (lockScreenMetadata.current.artist === lockScreenArtist) return;
    // Update only when the timed line changes. Keep the active session and its
    // cached cover, including when an earlier artwork request finishes later.
    lockScreenMetadata.current = {
      ...lockScreenMetadata.current,
      artist: lockScreenArtist,
    };
    player.updateLockScreenMetadata(lockScreenMetadata.current);
  }, [player, track, hasNext, lockScreenArtist]);
  // The native clock still drives AudioSession every 100 ms. Screens subscribe
  // only to semantic changes, so clock ticks cannot rebuild entire chapters.
  const { isBuffering, didJustFinish } = status;
  // The session reconciles user commands with native loading/loop events so
  // switching a source cannot briefly turn its pause control back into play.
  const playing = session.isPlaying;
  const buffering = isBuffering || session.transitioning;
  const pauseForVideo = useCallback(() => {
    if (!session.isPlaying && !session.transitioning) return;
    if (session.track?.kind === "hymn") {
      wasPlayingHymnRef.current = false;
      recordHymnPlayback(undefined, { force: true, flush: true });
    }
    userAction.current++;
    session.pause();
  }, [session, recordHymnPlayback]);
  const value = useMemo<AudioContextValue>(
    () => ({
      prepareForUpdate,
      pauseForVideo,
      track,
      queue,
      index,
      queueSource,
      playing,
      buffering,
      repeat,
      passageRepeat,
      rate,
      volume,
      playQueue,
      toggle: () => {
        userAction.current++;
        if (!track) {
          const state = useAppStore.getState();
          if (
            isVerseMissing(
              getChapterRecording(
                state.bookId,
                state.chapter,
                state.primaryLocale,
              ),
              state.selectedVerse,
            )
          ) {
            notify(
              "原录音未朗读本节 / This verse is not narrated in the source recording.",
            );
            return;
          }
          const tracks = chapterTracks(
            state.bookId,
            state.chapter,
            state.primaryLocale,
          );
          if (tracks.length)
            playQueue(
              tracks,
              Math.max(
                0,
                tracks.findIndex(
                  (t) =>
                    t.verse === state.selectedVerse ||
                    t.coveredVerses?.includes(state.selectedVerse),
                ),
              ),
            );
          else
            notify(
              !resourceServerUrl()
                ? "请配置资源服务地址 / Configure the resource server URL"
                : "此节暂无可定位的音频 / No aligned audio for this verse",
            );
        } else if (session.isPlaying) {
          if (session.track?.kind === "hymn") {
            wasPlayingHymnRef.current = false;
            recordHymnPlayback(undefined, { force: true, flush: true });
          }
          session.pause();
        } else if (didJustFinish && !track.scripturePassage)
          void session.playQueue(queue, index);
        else void session.resume();
      },
      seek: (time) => {
        userAction.current++;
        if (session.track?.kind === "hymn" && Number.isFinite(time)) {
          recordHymnPlayback(Math.max(0, time), { force: true, flush: true });
        }
        void session
          .seek(time)
          .catch(() => notify("无法跳转 / Could not seek"));
      },
      playFrom: (time) => {
        userAction.current++;
        if (session.track?.kind === "hymn" && Number.isFinite(time)) {
          recordHymnPlayback(Math.max(0, time), { force: true, flush: true });
        }
        void session.playFrom(time);
      },
      next: () => {
        userAction.current++;
        void session.next();
      },
      previous: () => {
        userAction.current++;
        void session.previous();
      },
      setRepeat,
      setPassageRepeat,
      setRate: (speed) => {
        userAction.current++;
        rateRef.current = speed;
        setRate(speed);
        session.configure({ rate: speed });
        if (session.track?.kind === "hymn") {
          recordHymnPlayback(undefined, {
            force: true,
            flush: true,
            rate: speed,
          });
        }
      },
      setVolume: (v) => {
        userAction.current++;
        volumeRef.current = v;
        setVolume(v);
        session.configure({ volume: v });
        if (session.track?.kind === "hymn") {
          recordHymnPlayback(undefined, { force: true, volume: v });
        }
      },
    }),
    [
      prepareForUpdate,
      pauseForVideo,
      track,
      queue,
      index,
      queueSource,
      playing,
      buffering,
      didJustFinish,
      repeat,
      passageRepeat,
      rate,
      volume,
      session,
      notify,
      playQueue,
      recordHymnPlayback,
      setRepeat,
      setPassageRepeat,
      setRate,
      setVolume,
    ],
  );
  const clockValue = useMemo(
    () => ({ player, playback, session }),
    [player, playback, session],
  );
  return (
    <AudioContext.Provider value={value}>
      <AudioClockContext.Provider value={clockValue}>
        {children}
      </AudioClockContext.Provider>
    </AudioContext.Provider>
  );
}
export function useAudio() {
  const context = useContext(AudioContext);
  if (!context) throw new Error("useAudio requires AudioProvider");
  return context;
}

/** Subscribe only the lyric/progress views to clock ticks, keeping page trees stable. */
export function useAudioProgress() {
  const clock = useContext(AudioClockContext);
  if (!clock) throw new Error("useAudioProgress requires AudioProvider");
  const status = useAudioPlayerStatus(clock.player);
  const { track } = useAudio();
  return {
    position: clock.session.transitioning
      ? clock.session.position
      : trackPosition(track, clock.playback.status(status).currentTime),
    duration: trackDuration(track, status.duration),
  };
}
