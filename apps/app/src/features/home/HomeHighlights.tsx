import React from "react";
import { View, Image, Pressable } from "react-native";
import { ArrowUpRight, Play, Pause, Headphones } from "lucide-react-native";
import { router } from "expo-router";
import { typeScale } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Txt, IconButton } from "../../shared/ui";
import { useI18n } from "../../shared/i18n";
import { useAudio } from "../audio/AudioProvider";
import { useHymns } from "../audio/useHymns";
import { HomeCard, HomeCardTitle } from "./HomeCard";

export function HomeWorship() {
  const { colors: c } = useTheme();
  const { bi, locale } = useI18n();
  const audio = useAudio();
  const hymnQueue = useHymns(locale);
  const featuredHymn = hymnQueue[0];
  const current = !!featuredHymn && audio.track?.id === featuredHymn.id;
  const playing = current && audio.playing;
  const PlaybackIcon = playing ? Pause : Play;
  return (
    <HomeCard
      label={bi("此刻的赞美", "A MOMENT OF WORSHIP")}
      action={
        <IconButton
          icon={ArrowUpRight}
          size={15}
          label={bi("更多赞美诗", "More hymns")}
          onPress={() => router.push("/music")}
        />
      }
    >
      {featuredHymn ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            playing
              ? bi(`暂停${featuredHymn.title}`, `Pause ${featuredHymn.title}`)
              : current
                ? bi(
                    `继续播放${featuredHymn.title}`,
                    `Resume ${featuredHymn.title}`,
                  )
                : bi(`播放${featuredHymn.title}`, `Play ${featuredHymn.title}`)
          }
          onPress={() =>
            current
              ? audio.toggle()
              : audio.playQueue(hymnQueue, 0, undefined, undefined, {
                  kind: "catalog",
                })
          }
          style={({ hovered, pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            borderRadius: 12,
            backgroundColor: hovered ? c.surfaceMuted : "transparent",
            opacity: pressed ? 0.65 : 1,
          })}
        >
          <Image
            source={featuredHymn.artwork}
            style={{
              width: 52,
              height: 52,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: c.border,
            }}
          />
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <HomeCardTitle>{featuredHymn.title}</HomeCardTitle>
            <Txt
              numberOfLines={1}
              style={{
                fontSize: typeScale.label,
                lineHeight: 20,
                color: c.textMuted,
              }}
            >
              {featuredHymn.subtitle}
            </Txt>
          </View>
          <View
            style={{
              backgroundColor: playing ? c.primary : c.primarySoft,
              borderRadius: 19,
              width: 38,
              height: 38,
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <PlaybackIcon
              size={16}
              color={playing ? c.onPrimary : c.primary}
              fill={playing ? c.onPrimary : c.primary}
            />
          </View>
        </Pressable>
      ) : (
        <View
          style={{
            flexDirection: "row",
            minHeight: 44,
            gap: 10,
            alignItems: "center",
          }}
        >
          <Headphones size={20} color={c.primary} strokeWidth={1.5} />
          <Txt
            style={{
              color: c.textMuted,
              fontSize: typeScale.label,
              flex: 1,
              lineHeight: 22,
            }}
          >
            {bi("暂无可用的平台诗歌", "No platform hymns available")}
          </Txt>
        </View>
      )}
    </HomeCard>
  );
}
