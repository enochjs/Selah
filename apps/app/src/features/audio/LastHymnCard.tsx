import React from "react";
import { Image, Pressable, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { Pause, Play } from "lucide-react-native";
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
  const isCurrent = audio.track?.id === saved.id;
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
  const openPlayerLabel = bi(`打开播放器：${title}`, `Open player: ${title}`);
  const pauseLabel = bi(`暂停 ${title}`, `Pause ${title}`);
  const showProgress = duration > 0 && (displayPosition > 0 || isCurrent);
  const progressPercent =
    showProgress && displayPosition > 0
      ? Math.max(2, Math.min(100, (displayPosition / duration) * 100))
      : 0;

  async function handleResumeAndOpen() {
    if (!saved || !playable) return;
    if (isCurrent) {
      if (!isPlaying) audio.toggle();
      router.push("/now-playing");
      return;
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
        );
        router.push("/now-playing");
      }
      return;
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
          );
          router.push("/now-playing");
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
  }

  const infoContent = (
    <>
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
        {!!subtitle && (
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
        )}
      </View>
    </>
  );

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

  if (isPlaying) {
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
            accessibilityLabel={openPlayerLabel}
            onPress={() => router.push("/now-playing")}
            style={({ pressed }) => ({
              flex: 1,
              minWidth: 0,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              opacity: pressed ? 0.72 : 1,
            })}
          >
            {infoContent}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={pauseLabel}
            onPress={audio.toggle}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              marginRight: -2,
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              opacity: pressed ? 0.72 : 1,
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
              <Pause size={16} color={c.onPrimary} fill={c.onPrimary} />
            </View>
          </Pressable>
        </View>
        {progressBar}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={resumeLabel}
      accessibilityState={{ disabled: !playable }}
      disabled={!playable}
      onPress={() => {
        void handleResumeAndOpen();
      }}
      style={({ hovered, pressed }) => ({
        borderRadius: 16,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: hovered ? c.surfaceMuted : c.surface,
        paddingHorizontal: 14,
        paddingVertical: 14,
        opacity: !playable ? 0.65 : pressed ? 0.72 : 1,
      })}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
        }}
      >
        {infoContent}
        <View
          aria-hidden
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: c.primary,
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Play
            size={16}
            color={c.onPrimary}
            fill={c.onPrimary}
            style={{ marginLeft: 2 }}
          />
        </View>
      </View>
      {progressBar}
    </Pressable>
  );
}
