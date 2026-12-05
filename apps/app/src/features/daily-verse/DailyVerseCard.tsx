import React, { useEffect, useState } from "react";
import { Image, Pressable, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import {
  Bookmark,
  ChevronRight,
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
import type { DailyVerseSharePayload } from "../../domain/daily-verse-sharing";
import { useAppStore } from "../../state/app-store";
import { useI18n } from "../../shared/i18n";
import { fonts, typeScale } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Eyebrow, Txt } from "../../shared/ui";
import { useScripturePlayback } from "../audio/useScripturePlayback";
import { formatDailyVerseText } from "./format-scripture";

const bannerFadeLocations = [0, 0.18, 0.42, 0.66, 0.86, 1] as const;

export function dailyBannerHeight(
  width: number,
  enLength: number,
  mobile: boolean,
): number {
  const clamp = (value: number, min: number, max: number) =>
    Math.round(Math.min(max, Math.max(min, value)));
  if (!mobile) return clamp(0.36 * width, 180, 260);
  if (enLength <= 120) return clamp(0.48 * width, 140, 196);
  if (enLength <= 180) return clamp(0.4 * width, 124, 168);
  return clamp(0.32 * width, 108, 140);
}

export function focusCropFrame(
  boxWidth: number,
  boxHeight: number,
  imageWidth: number,
  imageHeight: number,
  focusY: number,
) {
  const clampedFocus = Math.min(1, Math.max(0, focusY));
  const naturalHeight =
    imageWidth > 0 && imageHeight > 0
      ? (boxWidth * imageHeight) / imageWidth
      : boxHeight;
  if (naturalHeight >= boxHeight) {
    return {
      width: boxWidth,
      height: naturalHeight,
      top: -(naturalHeight - boxHeight) * clampedFocus,
      left: 0,
    };
  }
  const scaledWidth =
    imageHeight > 0 ? (boxHeight * imageWidth) / imageHeight : boxWidth;
  return {
    width: scaledWidth,
    height: boxHeight,
    top: 0,
    left: -(scaledWidth - boxWidth) / 2,
  };
}

export function hexWithAlpha(hex: string, alpha: number): string {
  if (alpha >= 1) return hex;
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function dailyBannerFadeColors(paperHex: string) {
  return [
    paperHex,
    hexWithAlpha(paperHex, 0.9),
    hexWithAlpha(paperHex, 0.62),
    hexWithAlpha(paperHex, 0.28),
    hexWithAlpha(paperHex, 0.08),
    hexWithAlpha(paperHex, 0),
  ] as const;
}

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
  const { colors: c, colorScheme } = useTheme();
  const { width } = useWindowDimensions();
  const mobile = width < 760;
  const narrow = width <= 360;
  const { bi, locale } = useI18n();
  const primaryLocale = useAppStore((state) => state.primaryLocale) ?? locale;
  const bookmarks = useAppStore((state) => state.bookmarks);
  const passage = dailyPassage(entry.reference, bibleRepository);
  const { passage: playback } = useScripturePlayback(passage?.reference);
  const [noticeKey, setNoticeKey] = useState<string | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);
  const [failedArtworkId, setFailedArtworkId] = useState<string | null>(null);

  const ownsPlayback = playback?.loaded ?? false;
  useEffect(() => {
    if (!onPlaybackOwnershipChange) return;
    onPlaybackOwnershipChange(ownsPlayback);
    return () => onPlaybackOwnershipChange(false);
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
  const playbackKey = `${entry.id}:${primaryLocale}`;
  const explainPlayback = (action: () => void) => {
    if (playbackDisabled) setNoticeKey(playbackKey);
    else action();
  };

  const date = new Date(`${entry.date}T12:00:00`).toLocaleDateString(
    locale === "zh" ? "zh-CN" : "en-US",
    { year: "numeric", month: "long", day: "numeric" },
  );

  const estimatedWidth = mobile
    ? Math.max(240, width - 42)
    : Math.min(680, Math.max(320, width - 66));
  const bannerWidth = measuredWidth ?? estimatedWidth;
  const bannerHeight = dailyBannerHeight(
    bannerWidth,
    passage.en.length,
    mobile,
  );
  const crop = focusCropFrame(
    bannerWidth,
    bannerHeight,
    artwork.width,
    artwork.height,
    artwork.focusY,
  );
  const fadeColors = dailyBannerFadeColors(c.dailyPaper);
  const veilAlpha = colorScheme === "dark" ? 0.08 : 0.04;
  const imageHidden = failedArtworkId === artwork.id;

  return (
    <View
      style={{
        width: "100%",
        flexGrow: 1,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: c.border,
        overflow: "hidden",
        backgroundColor: c.dailyPaper,
      }}
    >
      <View
        style={{
          paddingHorizontal: mobile ? 20 : 28,
          paddingTop: mobile ? 18 : 24,
          paddingBottom: 0,
          flexGrow: 1,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            columnGap: 8,
            rowGap: 4,
          }}
        >
          <Eyebrow color={c.primary}>
            {stale
              ? bi("最近经文", "Latest Scripture")
              : bi("每日经文", "Daily Scripture")}
          </Eyebrow>
          {onArchive ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={bi(
                `往日经文，当前 ${date}`,
                `Past days, current ${date}`,
              )}
              onPress={onArchive}
              style={({ hovered, pressed }) => ({
                minHeight: 44,
                marginVertical: -12,
                marginRight: -6,
                paddingHorizontal: 6,
                borderRadius: 10,
                flexDirection: "row",
                alignItems: "center",
                gap: 2,
                backgroundColor: hovered ? c.primarySoft : "transparent",
                opacity: pressed ? 0.65 : 1,
              })}
            >
              <Txt
                style={{
                  color: c.textMuted,
                  fontSize: typeScale.caption,
                  flexShrink: 1,
                }}
              >
                {date}
              </Txt>
              <ChevronRight size={13} color={c.textMuted} strokeWidth={1.8} />
            </Pressable>
          ) : (
            <Txt
              style={{
                color: c.textMuted,
                fontSize: typeScale.caption,
                flexShrink: 1,
              }}
            >
              {date}
            </Txt>
          )}
        </View>

        {stale && (
          <Txt
            style={{
              color: c.dailyMutedInk,
              fontSize: typeScale.caption,
              lineHeight: 20,
              marginTop: 10,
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
            marginTop: mobile ? 14 : 18,
            maxWidth: mobile ? undefined : 640,
            flexGrow: 1,
          }}
        >
          <Txt
            textBreakStrategy={primaryLocale === "zh" ? "simple" : undefined}
            lineBreakStrategyIOS={
              primaryLocale === "zh" ? "standard" : undefined
            }
            style={{
              fontFamily:
                primaryLocale === "en" ? fonts.scriptureEn : fonts.scriptureZh,
              color: c.dailyInk,
              fontSize: mobile
                ? primaryLocale === "zh" && narrow
                  ? 19
                  : 20
                : 24,
              lineHeight: mobile
                ? primaryLocale === "zh"
                  ? narrow
                    ? 30
                    : 32
                  : 30
                : primaryLocale === "zh"
                  ? 38
                  : 36,
            }}
          >
            {primaryText}
          </Txt>
          <Txt
            textBreakStrategy={otherLocale === "zh" ? "simple" : undefined}
            lineBreakStrategyIOS={otherLocale === "zh" ? "standard" : undefined}
            style={{
              color: c.dailyMutedInk,
              fontFamily:
                otherLocale === "en" ? fonts.scriptureEn : fonts.regular,
              fontSize: 15,
              lineHeight: otherLocale === "en" ? 23 : 24,
              marginTop: mobile ? 10 : 12,
            }}
          >
            {secondaryText}
          </Txt>
        </View>

        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            columnGap: 4,
            rowGap: 0,
            marginTop: 10,
            minHeight: 44,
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
              maxWidth: "100%",
              flexDirection: "row",
              alignItems: "center",
              gap: 2,
              opacity: pressed ? 0.65 : 1,
            })}
          >
            <Txt
              style={{
                color: c.dailyMutedInk,
                fontSize: typeScale.label,
                flexShrink: 1,
              }}
            >
              {passage.label[locale]}
            </Txt>
            <ChevronRight size={14} color={c.dailyMutedInk} strokeWidth={1.8} />
          </Pressable>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              marginLeft: "auto",
              marginRight: -12,
            }}
          >
            {playback && (
              <>
                <CardAction
                  label={
                    playback.playing
                      ? bi("暂停每日经文", "Pause daily Scripture")
                      : bi("播放每日经文", "Play daily Scripture")
                  }
                  active={playback.playing}
                  disabled={playbackDisabled}
                  hint={playbackDisabled ? unavailable : undefined}
                  onPress={() => explainPlayback(playback.toggle)}
                >
                  {playback.playing ? (
                    <Pause size={20} color={c.primary} strokeWidth={1.7} />
                  ) : (
                    <Play size={20} color={c.dailyInk} strokeWidth={1.7} />
                  )}
                </CardAction>
                <CardAction
                  label={bi("单节循环", "Repeat single verse")}
                  checked={playback.repeat}
                  active={playback.repeat}
                  disabled={playbackDisabled}
                  hint={playbackDisabled ? unavailable : undefined}
                  onPress={() => explainPlayback(playback.toggleRepeat)}
                >
                  <Repeat1
                    size={20}
                    color={playback.repeat ? c.primary : c.dailyInk}
                    strokeWidth={1.7}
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
              <Share2 size={20} color={c.dailyInk} strokeWidth={1.7} />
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
                size={20}
                color={saved ? c.primary : c.dailyInk}
                fill={saved ? c.primary : "none"}
                strokeWidth={1.7}
              />
            </CardAction>
          </View>
        </View>

        {playbackDisabled && noticeKey === playbackKey && (
          <Txt
            accessibilityLiveRegion="polite"
            style={{
              color: c.dailyMutedInk,
              fontSize: typeScale.caption,
              lineHeight: 19,
              marginTop: 2,
              marginBottom: 4,
            }}
          >
            {unavailable}
          </Txt>
        )}
      </View>

      <View
        pointerEvents="none"
        onLayout={(event) => {
          const next = Math.round(event.nativeEvent.layout.width);
          if (next > 0 && next !== measuredWidth) setMeasuredWidth(next);
        }}
        style={{
          marginTop: 4,
          width: "100%",
          height: bannerHeight,
          overflow: "hidden",
          backgroundColor: c.dailyPaper,
        }}
      >
        {!imageHidden && (
          <Image
            source={artwork.image}
            accessibilityIgnoresInvertColors
            resizeMode="cover"
            fadeDuration={0}
            onError={() => setFailedArtworkId(artwork.id)}
            style={{
              position: "absolute",
              left: crop.left,
              top: crop.top,
              width: crop.width,
              height: crop.height,
            }}
          />
        )}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: hexWithAlpha(c.dailyPaper, veilAlpha),
          }}
        />
        <LinearGradient
          pointerEvents="none"
          colors={fadeColors}
          locations={bannerFadeLocations}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: "45%",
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
  active = false,
  selected = false,
  checked,
  disabled = false,
  hint,
}: React.PropsWithChildren<{
  label: string;
  onPress: () => void;
  active?: boolean;
  selected?: boolean;
  checked?: boolean;
  disabled?: boolean;
  hint?: string;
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
        opacity: disabled ? 0.38 : pressed ? 0.65 : hovered ? 0.8 : 1,
      })}
    >
      <View
        pointerEvents="none"
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: !disabled && active ? c.primarySoft : "transparent",
        }}
      >
        {children}
      </View>
    </Pressable>
  );
}
