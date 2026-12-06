import React, { useMemo } from "react";
import { Image, Pressable, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { ChevronRight, ListMusic, Pause, Play } from "lucide-react-native";
import type { AudioTrack } from "../../domain/models";
import {
  resolveResumeHymnQueue,
  resumeHymnPosition,
  type LastHymnPlayback,
} from "../../domain/music-library";
import { formatTime } from "../../domain/playback";
import { useI18n } from "../../shared/i18n";
import { fonts, images, typeScale } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Txt } from "../../shared/ui";
import { useAppStore } from "../../state/app-store";
import { useAudio } from "./AudioProvider";
import { customTrack } from "./catalog";
import { audioUri } from "./media-storage";
import { useHymnSourceTarget } from "./music-source";

export function LastHymnCard({
  tracks,
  catalogStatus,
}: {
  tracks: AudioTrack[];
  catalogStatus: "loading" | "ready" | "offline";
}) {
  const { colors: c } = useTheme();
  const { bi } = useI18n();
  const { fontScale = 1 } = useWindowDimensions();
  const audio = useAudio();
  const lastHymnPlayback = useAppStore((s) => s.lastHymnPlayback);
  const recentHymns = useAppStore((s) => s.recentHymns);
  const songs = useAppStore((s) => s.songs);
  const notify = useAppStore((s) => s.notify);

  const saved: LastHymnPlayback | null =
    lastHymnPlayback ??
    (recentHymns.length > 0
      ? {
          id: recentHymns[0].id,
          title: recentHymns[0].title,
          position: 0,
          updatedAt: recentHymns[0].playedAt,
        }
      : null);

  const isCurrent = !!saved && audio.track?.id === saved.id;
  const effectiveSource = saved
    ? isCurrent
      ? (audio.queueSource ?? saved.source)
      : saved.source
    : null;
  const catalogIds = useMemo(
    () => new Set(tracks.map((item) => item.id)),
    [tracks],
  );
  const sourceTarget = useHymnSourceTarget(
    effectiveSource,
    saved?.id,
    catalogIds,
  );

  if (!saved) return null;

  const track = tracks.find((item) => item.id === saved.id);
  const localSong = !track
    ? songs.find((item) => item.id === saved.id)
    : undefined;
  if (!track && !localSong && catalogStatus !== "loading") return null;

  const title = track?.title ?? localSong?.title ?? saved.title;
  const subtitle =
    track?.subtitle ??
    (localSong
      ? bi(
          "历史本地录音 · 离线可用",
          "Previous recording · Available offline",
        )
      : "");
  const artwork = track?.artwork ?? images.morning;
  const duration =
    track?.duration && Number.isFinite(track.duration) && track.duration > 0
      ? track.duration
      : saved.duration && Number.isFinite(saved.duration) && saved.duration > 0
        ? saved.duration
        : 0;
  const isPlaying = isCurrent && audio.playing;
  const displayPosition = resumeHymnPosition(
    saved.position,
    duration || undefined,
  );
  const playable = Boolean(track || localSong);
  const timeLabel =
    displayPosition > 0
      ? duration > 0
        ? `${formatTime(displayPosition)} / ${formatTime(duration)}`
        : formatTime(displayPosition)
      : duration > 0
        ? isCurrent
          ? `0:00 / ${formatTime(duration)}`
          : formatTime(duration)
        : "";
  const statusLabel = isPlaying
    ? bi("正在播放", "Now playing")
    : bi("上次播放", "Last played");
  const resumeLabel =
    displayPosition > 0
      ? bi(
          `继续播放 ${title}，从 ${formatTime(displayPosition)} 开始`,
          `Continue playing ${title} from ${formatTime(displayPosition)}`,
        )
      : bi(`继续播放 ${title}`, `Continue playing ${title}`);
  const openBodyLabel = sourceTarget
    ? bi(
        `打开歌单：${sourceTarget.title}，定位到 ${title}`,
        `Open playlist: ${sourceTarget.title}, locate ${title}`,
      )
    : bi(`打开播放器：${title}`, `Open player: ${title}`);
  const pauseLabel = bi(`暂停 ${title}`, `Pause ${title}`);
  const showProgress = duration > 0 && (displayPosition > 0 || isCurrent);
  const progressPercent =
    showProgress && displayPosition > 0
      ? Math.max(2, Math.min(100, (displayPosition / duration) * 100))
      : 0;

  async function startSavedPlayback(): Promise<boolean> {
    if (!saved || !playable) return false;
    if (isCurrent) {
      if (!isPlaying) audio.toggle();
      return true;
    }
    const startPosition = resumeHymnPosition(
      saved.position,
      duration || undefined,
    );
    if (track) {
      const resolved = resolveResumeHymnQueue(saved, tracks);
      if (resolved) {
        if (saved.rate !== undefined) audio.setRate?.(saved.rate);
        if (saved.volume !== undefined) audio.setVolume?.(saved.volume);
        audio.playQueue(
          resolved.queue,
          resolved.index,
          saved.repeat,
          startPosition,
          saved.source ?? null,
        );
        return true;
      }
      return false;
    }
    if (localSong) {
      try {
        const localTracks = await Promise.all(
          songs.map(async (item) =>
            customTrack(item, await audioUri(item.uri)),
          ),
        );
        const resolved = resolveResumeHymnQueue(saved, localTracks);
        if (resolved) {
          if (saved.rate !== undefined) audio.setRate?.(saved.rate);
          if (saved.volume !== undefined) audio.setVolume?.(saved.volume);
          audio.playQueue(
            resolved.queue,
            resolved.index,
            saved.repeat,
            startPosition,
            null,
          );
          return true;
        }
      } catch {
        notify(
          bi(
            "无法读取历史音频，请检查文件是否仍在设备上。",
            "Unable to read this recording. Check that the file is still on this device.",
          ),
        );
      }
    }
    return false;
  }

  async function handleOpenBody() {
    if (sourceTarget) {
      router.push(sourceTarget.route);
      return;
    }
    if (isCurrent) {
      router.push("/now-playing");
      return;
    }
    if (await startSavedPlayback()) {
      router.push("/now-playing");
    }
  }

  async function handleTogglePlayInPlace() {
    if (isPlaying) {
      audio.toggle();
      return;
    }
    await startSavedPlayback();
  }

  const progressBar = showProgress ? (
    <View
      aria-hidden
      style={{
        marginTop: 12,
        height: 3,
        borderRadius: 2,
        backgroundColor: c.primarySoft,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          height: "100%",
          width: `${progressPercent}%`,
          borderRadius: 2,
          backgroundColor: c.primary,
        }}
      />
    </View>
  ) : null;

  return (
    <View
      style={{
        borderRadius: 16,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
        paddingHorizontal: 14,
        paddingVertical: 14,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={openBodyLabel}
          accessibilityState={{ disabled: !sourceTarget && !playable }}
          disabled={!sourceTarget && !playable}
          onPress={() => {
            void handleOpenBody();
          }}
          style={({ hovered, pressed }) => ({
            flex: 1,
            minWidth: 0,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            borderRadius: 12,
            backgroundColor: hovered ? c.surfaceMuted : "transparent",
            opacity: !sourceTarget && !playable ? 0.65 : pressed ? 0.72 : 1,
          })}
        >
          <Image
            source={artwork}
            accessibilityIgnoresInvertColors
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: c.border,
              flexShrink: 0,
            }}
          />
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                flexWrap: "wrap",
                columnGap: 6,
                rowGap: 2,
              }}
            >
              <Txt
                style={{
                  fontSize: typeScale.caption,
                  lineHeight: 17,
                  fontFamily: fonts.medium,
                  color: c.primary,
                }}
              >
                {statusLabel}
              </Txt>
              {!!timeLabel && (
                <Txt
                  style={{
                    fontSize: typeScale.caption,
                    lineHeight: 17,
                    color: c.textMuted,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  · {timeLabel}
                </Txt>
              )}
            </View>
            <Txt
              numberOfLines={fontScale > 1.3 ? 2 : 1}
              style={{
                fontFamily: fonts.medium,
                fontSize: 16,
                lineHeight: 22,
                color: c.text,
              }}
            >
              {title}
            </Txt>
            {sourceTarget ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                  minWidth: 0,
                }}
              >
                <ListMusic
                  aria-hidden
                  size={12}
                  color={c.primary}
                  strokeWidth={1.8}
                />
                <Txt
                  numberOfLines={1}
                  style={{
                    fontSize: typeScale.caption,
                    lineHeight: 18,
                    color: c.primary,
                    flexShrink: 1,
                  }}
                >
                  {sourceTarget.title}
                </Txt>
                <ChevronRight aria-hidden size={13} color={c.primary} />
              </View>
            ) : (
              !!subtitle && (
                <Txt
                  numberOfLines={1}
                  style={{
                    fontSize: typeScale.caption,
                    lineHeight: 18,
                    color: c.textMuted,
                  }}
                >
                  {subtitle}
                </Txt>
              )
            )}
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? pauseLabel : resumeLabel}
          accessibilityState={{ disabled: !isPlaying && !playable }}
          disabled={!isPlaying && !playable}
          onPress={() => {
            void handleTogglePlayInPlace();
          }}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            marginRight: -2,
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            opacity: !isPlaying && !playable ? 0.5 : pressed ? 0.72 : 1,
          })}
        >
          <View
            aria-hidden
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: c.primary,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {isPlaying ? (
              <Pause size={16} color={c.onPrimary} fill={c.onPrimary} />
            ) : (
              <Play
                size={16}
                color={c.onPrimary}
                fill={c.onPrimary}
                style={{ marginLeft: 2 }}
              />
            )}
          </View>
        </Pressable>
      </View>
      {progressBar}
    </View>
  );
}
