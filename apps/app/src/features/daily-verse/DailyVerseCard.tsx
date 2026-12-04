import React, { useEffect, useState } from "react";
import { Image, Pressable, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import {
  Bookmark,
  ChevronRight,
  History,
  Pause,
  Play,
  Repeat1,
  Share2,
} from "lucide-react-native";
import type {
  DailyVerseCatalog,
  DailyVerseEntry,
} from "@selah/content/daily-verses";
import { dailyVerseArtworkSelection } from "../../data/daily-verse-artwork";
import { bibleRepository } from "../../data/bible-repository";
import { dailyPassage, passageBookmarkKeys } from "../../domain/daily-verse";
import {
  shareInk,
  shareMutedInk,
  sharePaper,
  type DailyVerseSharePayload,
} from "../../domain/daily-verse-sharing";
import { useAppStore } from "../../state/app-store";
import { useI18n } from "../../shared/i18n";
import { fonts, typeScale } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Eyebrow, Txt } from "../../shared/ui";
import { useScripturePlayback } from "../audio/useScripturePlayback";
import { formatDailyVerseText } from "./format-scripture";

const artworkFade = [
  sharePaper,
  "rgba(253,251,244,.83)",
  "rgba(253,251,244,.25)",
  "rgba(253,251,244,0)",
] as const;
const artworkFadeStops = [0, 0.28, 0.72, 1] as const;

export function DailyVerseCard({
  entry,
  catalog,
  stale = false,
  onArchive,
  onShare,
  onOpenChapter,
  onPlaybackOwnershipChange,
}: {
  entry: DailyVerseEntry;
  catalog?: DailyVerseCatalog;
  stale?: boolean;
  onArchive?: () => void;
  onShare: (payload: DailyVerseSharePayload) => void;
  onOpenChapter?: () => void;
  onPlaybackOwnershipChange?: (active: boolean) => void;
}) {
  const { width, fontScale = 1 } = useWindowDimensions();
  const mobile = width < 760;
  const narrow = width <= 375;
  const { bi, locale } = useI18n();
  const primaryLocale = useAppStore((state) => state.primaryLocale) ?? locale;
  const bookmarks = useAppStore((state) => state.bookmarks);
  const passage = dailyPassage(entry.reference, bibleRepository);
  const { passage: playback } = useScripturePlayback(passage?.reference);
  const [noticeKey, setNoticeKey] = useState<string | null>(null);
  const ownsPlayback = playback?.loaded ?? false;
  useEffect(() => {
    onPlaybackOwnershipChange?.(ownsPlayback);
    return () => onPlaybackOwnershipChange?.(false);
  }, [onPlaybackOwnershipChange, ownsPlayback]);
  const keys = passageBookmarkKeys(entry.reference);
  const saved = keys.every((key) => bookmarks.includes(key));
  if (!passage) return null;
  const otherLocale = primaryLocale === "zh" ? "en" : "zh";
  const primaryText = formatDailyVerseText(
    passage[primaryLocale],
    primaryLocale,
  );
  const secondaryText = formatDailyVerseText(passage[otherLocale], otherLocale);
  const reference = entry.reference;
  const artwork = dailyVerseArtworkSelection(entry.date, catalog);
  const unavailable = playback?.unavailableReason;
  const playbackDisabled = !!unavailable && !ownsPlayback;
  const playbackKey = entry.id + ":" + primaryLocale;
  const explainPlayback = (action: () => void) => {
    if (playbackDisabled) setNoticeKey(playbackKey);
    else action();
  };
  const date = new Date(`${entry.date}T12:00:00`).toLocaleDateString(
    locale === "zh" ? "zh-CN" : "en-US",
    { year: "numeric", month: "long", day: "numeric" },
  );
  return (
    <View
      style={{
        width: "100%",
        flexGrow: 1,
        borderRadius: 20,
        overflow: "hidden",
        backgroundColor: sharePaper,
      }}
    >
      <View
        style={{
          paddingHorizontal: mobile ? 15 : 28,
          paddingTop: mobile ? 13 : 24,
          paddingBottom: mobile ? 3 : 8,
          flexGrow: 1,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 4,
          }}
        >
          <Eyebrow color={shareInk}>
            {stale
              ? bi("最近经文", "Latest Scripture")
              : bi("每日经文", "Daily Scripture")}
          </Eyebrow>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              marginVertical: mobile ? -7 : 0,
            }}
          >
            <Txt
              style={{
                color: shareMutedInk,
                fontSize: typeScale.caption,
                flexShrink: 1,
              }}
            >
              {date}
            </Txt>
            {onArchive && (
              <CardAction
                label={bi("往日经文", "Past days")}
                onPress={onArchive}
              >
                <History size={18} color={shareMutedInk} strokeWidth={1.6} />
              </CardAction>
            )}
          </View>
        </View>
        {stale && (
          <Txt
            style={{
              color: shareMutedInk,
              fontSize: typeScale.caption,
              lineHeight: 21,
              marginTop: 12,
            }}
          >
            {bi(
              "今日内容暂不可用，以下为最近一期经文。",
              "Today’s content is unavailable. Showing the most recent dated Scripture.",
            )}
          </Txt>
        )}
        <View
          style={{
            marginTop: mobile ? 9 : 20,
            maxWidth: 760,
            flexGrow: 1,
            width: "100%",
          }}
        >
          <Txt
            textBreakStrategy={primaryLocale === "zh" ? "simple" : "balanced"}
            style={{
              fontFamily:
                primaryLocale === "en" ? fonts.serif : fonts.scriptureZh,
              color: shareInk,
              fontSize: mobile ? (narrow ? 19 : 20) : 25,
              lineHeight: mobile ? (narrow ? 25 : 27) : 36,
            }}
          >
            {primaryText}
          </Txt>
          <Txt
            textBreakStrategy={otherLocale === "zh" ? "simple" : "balanced"}
            style={{
              color: otherLocale === "zh" ? "#334A3A" : shareMutedInk,
              fontFamily: otherLocale === "en" ? fonts.serif : fonts.regular,
              fontSize: 15,
              lineHeight: mobile ? 21 : 26,
              marginTop: mobile ? 8 : 14,
            }}
          >
            {secondaryText}
          </Txt>
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 4,
            marginTop: mobile ? 4 : 8,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={bi(
              `阅读${passage.label.zh}原章`,
              `Read ${passage.label.en} in its chapter`,
            )}
            onPress={() => {
              onOpenChapter?.();
              useAppStore
                .getState()
                .setChapter(
                  reference.bookId,
                  reference.chapter,
                  reference.verse,
                );
              router.push("/bible");
            }}
            style={({ pressed }) => ({
              minHeight: 44,
              flexDirection: "row",
              alignItems: "center",
              gap: 2,
              opacity: pressed ? 0.65 : 1,
              flexBasis: fontScale >= 1.3 ? 134 : 98,
              minWidth: fontScale >= 1.3 ? 134 : 98,
              flexGrow: 1,
              flexShrink: 1,
            })}
          >
            <Txt
              style={{
                color: shareMutedInk,
                fontSize: typeScale.label,
                flexShrink: 1,
              }}
            >
              {passage.label[locale]}
            </Txt>
            <ChevronRight size={14} color={shareMutedInk} />
          </Pressable>
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", maxWidth: "100%" }}
          >
            {playback && (
              <>
                <CardAction
                  label={
                    playback.playing
                      ? bi("暂停每日经文", "Pause daily Scripture")
                      : bi("播放每日经文", "Play daily Scripture")
                  }
                  disabled={playbackDisabled}
                  hint={playbackDisabled ? unavailable : undefined}
                  primary
                  onPress={() => explainPlayback(playback.toggle)}
                >
                  {playback.playing ? (
                    <Pause
                      size={17}
                      color={playbackDisabled ? shareMutedInk : sharePaper}
                      fill={playbackDisabled ? shareMutedInk : sharePaper}
                    />
                  ) : (
                    <Play
                      size={17}
                      color={playbackDisabled ? shareMutedInk : sharePaper}
                      fill={playbackDisabled ? shareMutedInk : sharePaper}
                    />
                  )}
                </CardAction>
                <CardAction
                  label={bi("单节循环", "Repeat single verse")}
                  checked={playback.repeat}
                  disabled={playbackDisabled}
                  hint={playbackDisabled ? unavailable : undefined}
                  onPress={() => explainPlayback(playback.toggleRepeat)}
                >
                  <Repeat1
                    size={19}
                    color={playback.repeat ? "#315941" : shareInk}
                    strokeWidth={playback.repeat ? 2.2 : 1.7}
                  />
                </CardAction>
              </>
            )}
            <CardAction
              label={bi("分享经文图片", "Share Scripture image")}
              onPress={() =>
                onShare({
                  date: entry.date,
                  reference: passage.label[primaryLocale],
                  primaryText,
                  secondaryText,
                  primaryLocale,
                  artworkId: artwork.id,
                })
              }
            >
              <Share2 size={19} color={shareInk} strokeWidth={1.7} />
            </CardAction>
            <CardAction
              label={
                saved
                  ? bi("取消收藏每日经文", "Unsave daily Scripture")
                  : bi("收藏每日经文", "Save daily Scripture")
              }
              selected={saved}
              onPress={() => {
                for (const key of keys)
                  if (saved || !bookmarks.includes(key))
                    useAppStore.getState().toggleBookmark(key);
              }}
            >
              <Bookmark
                size={19}
                color={shareInk}
                fill={saved ? shareInk : "none"}
                strokeWidth={1.7}
              />
            </CardAction>
          </View>
        </View>
        {playbackDisabled && noticeKey === playbackKey && (
          <Txt
            accessibilityLiveRegion="polite"
            style={{
              color: shareMutedInk,
              fontSize: typeScale.caption,
              lineHeight: 19,
              marginTop: 2,
            }}
          >
            {unavailable}
          </Txt>
        )}
      </View>
      <View
        pointerEvents="none"
        style={{
          width: "100%",
          aspectRatio: mobile ? 1.9 : 2.1,
        }}
      >
        <Image
          source={artwork.image}
          accessibilityIgnoresInvertColors
          resizeMode="cover"
          fadeDuration={0}
          style={{ width: "100%", height: "100%" }}
        />
        <LinearGradient
          pointerEvents="none"
          colors={artworkFade}
          locations={artworkFadeStops}
          style={{
            position: "absolute",
            top: 0,
            width: "100%",
            height: "35%",
          }}
        />
      </View>
    </View>
  );
}

function CardAction({
  children,
  label,
  onPress,
  selected = false,
  checked,
  disabled = false,
  hint,
  primary = false,
}: React.PropsWithChildren<{
  label: string;
  onPress: () => void;
  selected?: boolean;
  checked?: boolean;
  disabled?: boolean;
  hint?: string;
  primary?: boolean;
}>) {
  const { colors: c } = useTheme();
  return (
    <Pressable
      accessibilityRole={checked === undefined ? "button" : "switch"}
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{
        selected: checked === undefined ? selected : undefined,
        checked,
        disabled: disabled || undefined,
      }}
      onPress={onPress}
      style={({ hovered, pressed }) => ({
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 12,
        backgroundColor:
          selected || checked || hovered ? c.primarySoft : "transparent",
        opacity: disabled ? 0.56 : pressed ? 0.65 : 1,
      })}
    >
      {primary ? (
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: 17,
            justifyContent: "center",
            alignItems: "center",
            backgroundColor: disabled ? "#D8E0D3" : "#405B48",
          }}
        >
          {children}
        </View>
      ) : (
        children
      )}
    </Pressable>
  );
}
