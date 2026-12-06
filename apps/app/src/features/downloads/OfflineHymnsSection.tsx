import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { router } from "expo-router";
import { Music2, Pause, Play, Search, X } from "lucide-react-native";
import type { AudioTrack } from "../../domain/models";
import type { HymnDownload, OfflineState } from "../../domain/offline-audio";
import { filterDownloadedHymns } from "../../domain/offline-audio-selection";
import { useI18n } from "../../shared/i18n";
import { fonts, images } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Button, IconButton, Panel, Txt } from "../../shared/ui";
import { useAudio } from "../audio/AudioProvider";
import { hymns } from "../audio/catalog";
import { useOfflineAudioCatalog } from "./OfflineAudioProvider";
import { HymnDownloadButton } from "./HymnDownloadButton";
import { bytesLabel } from "./download-format";

function OfflineHymnRow({
  entry,
  track,
  readyTracks,
  network,
  wifiOnly,
  focused,
}: {
  entry: HymnDownload;
  track: AudioTrack | undefined;
  readyTracks: AudioTrack[];
  network: OfflineState["network"];
  wifiOnly: boolean;
  focused?: boolean;
}) {
  const { colors: c } = useTheme();
  const { bi } = useI18n();
  const audio = useAudio();
  const title = track?.title ?? bi(entry.hymn.titleZh, entry.hymn.titleEn);
  const current = audio.track?.id === entry.hymn.id;
  const playing = current && audio.playing;
  const status = {
    complete: bi("离线可用", "Available offline"),
    downloading: bi("正在下载", "Downloading"),
    queued: bi("排队中", "Queued"),
    waiting:
      network === "offline"
        ? bi("等待联网", "Waiting for connection")
        : wifiOnly
          ? bi("等待 Wi-Fi", "Waiting for Wi-Fi")
          : bi("等待网络", "Waiting for a connection"),
    paused: bi("已暂停", "Paused"),
    failed:
      entry.error === "storage"
        ? bi("存储空间不足", "Not enough storage")
        : entry.error === "integrity"
          ? bi("文件校验失败，请重试", "Verification failed. Retry download")
          : bi("下载失败，请重试", "Download failed. Retry"),
  }[entry.status];
  const size = entry.files.reduce((sum, file) => sum + file.size, 0);
  const managementTrack: AudioTrack = track ?? {
    id: entry.hymn.id,
    title,
    kind: "hymn",
    subtitle: bi(entry.hymn.subtitleZh, entry.hymn.subtitleEn),
    source: { uri: entry.hymn.audioPath },
    artwork: images.morning,
    hymn: entry.hymn,
  };
  const highlighted = current || !!focused;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        borderBottomWidth: 1,
        borderColor: c.border,
        borderRadius: highlighted ? 10 : 0,
        backgroundColor: highlighted ? c.primarySoft : "transparent",
        paddingVertical: 8,
        paddingHorizontal: highlighted ? 8 : 4,
      }}
    >
      <IconButton
        icon={playing ? Pause : Play}
        active={playing}
        disabled={!track || entry.status !== "complete"}
        label={
          playing
            ? bi(`暂停 ${title}`, `Pause ${title}`)
            : bi(`离线播放 ${title}`, `Play ${title} offline`)
        }
        onPress={() => {
          if (current) audio.toggle();
          else {
            const index = readyTracks.findIndex(
              (item) => item.id === entry.hymn.id,
            );
            if (index >= 0)
              audio.playQueue(readyTracks, index, undefined, undefined, {
                kind: "downloads",
              });
          }
        }}
      />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Txt
          numberOfLines={2}
          style={{
            fontFamily: fonts.medium,
            lineHeight: 22,
            color: highlighted ? c.primaryStrong : c.text,
          }}
        >
          {title}
        </Txt>
        <Txt
          style={{
            color: entry.status === "failed" ? c.danger : c.textMuted,
            fontSize: 12,
            lineHeight: 19,
          }}
        >
          {status}
          {size > 0 ? ` · ${bytesLabel(size)}` : ""}
        </Txt>
      </View>
      <HymnDownloadButton track={managementTrack} manage />
    </View>
  );
}

export function OfflineHymnsSection({
  standalone = false,
  focusId,
  contentContainerStyle,
}: {
  standalone?: boolean;
  focusId?: string;
  contentContainerStyle?: StyleProp<ViewStyle>;
}) {
  const { colors: c } = useTheme();
  const { bi, locale } = useI18n();
  const audio = useAudio();
  const { state } = useOfflineAudioCatalog();
  const [search, setSearch] = useState("");
  const listRef = useRef<FlatList<{
    id: string;
    entry: HymnDownload;
    track: AudioTrack | undefined;
  }> | null>(null);
  const scrolledFocusRef = useRef<string | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    },
    [],
  );
  const entries = useMemo(
    () =>
      Object.values(state.chapters).filter(
        (entry): entry is HymnDownload => entry.kind === "hymn",
      ),
    [state.chapters],
  );
  const tracks = useMemo(
    () =>
      new Map(
        hymns(
          locale,
          entries.map((entry) => entry.hymn),
        ).map((track) => [track.id, track]),
      ),
    [entries, locale],
  );
  const visible = useMemo(
    () =>
      filterDownloadedHymns(entries, search).map((entry) => ({
        id: entry.key,
        entry,
        track: tracks.get(entry.hymn.id),
      })),
    [entries, search, tracks],
  );
  useEffect(() => {
    if (!focusId || !visible.length || scrolledFocusRef.current === focusId)
      return;
    const targetIndex = visible.findIndex(
      (item) => item.entry.hymn.id === focusId,
    );
    if (targetIndex < 0) return;
    scrolledFocusRef.current = focusId;
    const frame = requestAnimationFrame(() => {
      try {
        listRef.current?.scrollToIndex?.({
          index: targetIndex,
          viewPosition: 0.3,
          animated: false,
        });
      } catch {
        // Ignore before measurement.
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [focusId, visible]);
  const handleScrollToIndexFailed = useCallback(
    (info: { index: number; averageItemLength: number }) => {
      listRef.current?.scrollToOffset?.({
        offset: Math.max(0, info.averageItemLength * info.index),
        animated: false,
      });
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      retryTimerRef.current = setTimeout(() => {
        try {
          listRef.current?.scrollToIndex?.({
            index: info.index,
            viewPosition: 0.3,
            animated: false,
          });
        } catch {
          // Ignore on retry failure.
        }
      }, 120);
    },
    [],
  );
  const readyTracks = useMemo(
    () =>
      visible.flatMap(({ entry, track }) =>
        entry.status === "complete" && track ? [track] : [],
      ),
    [visible],
  );
  const storedBytes = useMemo(() => {
    const stored = new Map<string, number>();
    for (const entry of entries)
      for (const file of entry.files) {
        const asset = state.assets[file.path];
        if (asset?.sha256 === file.sha256) stored.set(file.path, asset.size);
      }
    return [...stored.values()].reduce((sum, size) => sum + size, 0);
  }, [entries, state.assets]);
  const searchLabel = bi("搜索歌名", "Search song titles");
  const completeCount = entries.filter(
    ({ status }) => status === "complete",
  ).length;
  const summary = standalone
    ? bi(
        `${completeCount} / ${entries.length} 首已下载`,
        `${completeCount} / ${entries.length} songs saved`,
      )
    : bi(
        `${entries.length} 首`,
        entries.length === 1 ? "1 song" : `${entries.length} songs`,
      );
  return (
    <FlatList
      ref={listRef}
      data={visible}
      onScrollToIndexFailed={handleScrollToIndexFailed}
      windowSize={7}
      style={{ flex: 1, minHeight: 0 }}
      contentContainerStyle={contentContainerStyle}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListHeaderComponent={
        entries.length ? (
          <View style={{ gap: 10, paddingBottom: 10 }}>
            <Txt style={{ fontSize: 13, color: c.textMuted }}>
              {summary}
              {storedBytes > 0
                ? bi(
                    ` · 占用 ${bytesLabel(storedBytes)}`,
                    ` · ${bytesLabel(storedBytes)} stored`,
                  )
                : ""}
            </Txt>
            <Panel
              style={{
                flexDirection: "row",
                alignItems: "center",
                minHeight: 46,
                paddingLeft: 12,
                borderRadius: 10,
                gap: 8,
              }}
            >
              <Search size={17} color={c.textMuted} />
              <TextInput
                accessibilityLabel={searchLabel}
                placeholder={searchLabel}
                placeholderTextColor={c.textMuted}
                value={search}
                onChangeText={setSearch}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                style={{
                  flex: 1,
                  minWidth: 0,
                  minHeight: 44,
                  paddingVertical: 8,
                  paddingRight: 8,
                  color: c.text,
                  fontFamily: fonts.regular,
                  fontSize: 16,
                }}
              />
              {search !== "" && (
                <IconButton
                  icon={X}
                  label={bi("清除搜索", "Clear search")}
                  onPress={() => setSearch("")}
                />
              )}
            </Panel>
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        entries.length || standalone || !state.ready ? (
          <Txt
            accessibilityLiveRegion="polite"
            style={{ color: c.textMuted, lineHeight: 23, paddingVertical: 12 }}
          >
            {entries.length
              ? bi("没有找到匹配的诗歌。", "No matching songs.")
              : state.ready
                ? bi(
                    "下载的诗歌会出现在这里。",
                    "Downloaded songs will appear here.",
                  )
                : bi("正在读取下载记录…", "Loading downloaded songs…")}
          </Txt>
        ) : (
          <Panel style={{ padding: 24, alignItems: "center", gap: 12 }}>
            <Music2 color={c.primary} size={28} strokeWidth={1.5} />
            <Txt style={{ fontFamily: fonts.medium }}>
              {bi("还没有下载的诗歌", "No downloaded songs yet")}
            </Txt>
            <Button
              secondary
              onPress={() =>
                router.push({
                  pathname: "/music/collection",
                  params: { kind: "catalog" },
                })
              }
            >
              {bi("前往诗歌库", "Browse the song library")}
            </Button>
          </Panel>
        )
      }
      renderItem={({ item }) => (
        <OfflineHymnRow
          entry={item.entry}
          track={item.track}
          readyTracks={readyTracks}
          network={state.network}
          wifiOnly={state.wifiOnly}
          focused={!audio.track?.id && focusId === item.entry.hymn.id}
        />
      )}
    />
  );
}
