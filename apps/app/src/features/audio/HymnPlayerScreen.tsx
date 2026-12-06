import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import {
  ArrowLeft,
  ChevronRight,
  MoreHorizontal,
  Share2,
} from "lucide-react-native";
import { useI18n } from "../../shared/i18n";
import { fonts } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Button, IconButton, Txt } from "../../shared/ui";
import { useAudio } from "./AudioProvider";
import { AudioControlsDialog } from "./AudioControlsDialog";
import { HymnNowPlaying } from "./HymnNowPlaying";
import { useHymnSourceTarget } from "./music-source";
import { useHymnShare } from "./useHymnShare";

export function HymnPlayerScreen() {
  const { colors: c } = useTheme();
  const { bi } = useI18n();
  const audio = useAudio();
  const share = useHymnShare(audio.track);
  const [section, setSection] = useState<"settings" | "queue" | null>(null);
  const hymnTrack = audio.track?.kind === "hymn" ? audio.track : null;
  const sourceTarget = useHymnSourceTarget(audio.queueSource, hymnTrack?.id);
  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/music");
  };
  const openSource = sourceTarget
    ? () => {
        if (typeof router.navigate === "function") {
          router.navigate(sourceTarget.route);
        } else {
          router.replace(sourceTarget.route);
        }
      }
    : undefined;
  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: c.background }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 16,
          paddingVertical: 6,
        }}
      >
        <IconButton
          icon={ArrowLeft}
          onPress={back}
          label={bi("返回聆听", "Back to listening")}
          size={20}
        />
        {sourceTarget && openSource ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={bi(
              `返回歌单：${sourceTarget.title}`,
              `Back to playlist: ${sourceTarget.title}`,
            )}
            onPress={openSource}
            style={({ pressed }) => ({
              flex: 1,
              minWidth: 0,
              minHeight: 44,
              marginLeft: share ? 40 : 0,
              paddingHorizontal: 8,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.68 : 1,
            })}
          >
            <Txt
              numberOfLines={1}
              style={{
                fontSize: 10,
                lineHeight: 14,
                letterSpacing: 1,
                color: c.textMuted,
              }}
            >
              {bi("正在播放自", "PLAYING FROM")}
            </Txt>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 2,
                maxWidth: "100%",
              }}
            >
              <Txt
                numberOfLines={1}
                style={{
                  fontSize: 13,
                  lineHeight: 18,
                  fontFamily: fonts.medium,
                  color: c.primary,
                  flexShrink: 1,
                }}
              >
                {sourceTarget.title}
              </Txt>
              <ChevronRight aria-hidden size={14} color={c.primary} />
            </View>
          </Pressable>
        ) : (
          <Txt
            accessibilityRole="header"
            style={{
              flex: 1,
              marginLeft: share ? 48 : 0,
              textAlign: "center",
              fontSize: 11,
              letterSpacing: 2,
              color: c.primary,
            }}
          >
            {bi("此刻 · 聆听", "NOW PLAYING")}
          </Txt>
        )}
        {!!share && (
          <IconButton
            icon={Share2}
            onPress={share}
            label={bi("分享诗歌", "Share hymn")}
            size={20}
            style={{ width: 48, height: 48 }}
          />
        )}
        {hymnTrack ? (
          <IconButton
            icon={MoreHorizontal}
            onPress={() => setSection("settings")}
            label={bi("播放设置", "Playback settings")}
            size={21}
          />
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>
      {hymnTrack ? (
        <HymnNowPlaying onRequestControls={setSection} />
      ) : (
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            padding: 28,
            gap: 16,
          }}
        >
          <Txt style={{ color: c.textMuted }}>
            {bi("选一首诗歌，安静聆听。", "Choose a song and settle in.")}
          </Txt>
          <Button secondary onPress={() => router.replace("/music")}>
            {bi("浏览诗歌", "Browse songs")}
          </Button>
        </View>
      )}
      <AudioControlsDialog
        visible={section === "settings" || section === "queue"}
        initialSection={section === "queue" ? "queue" : "settings"}
        onClose={() => setSection(null)}
        sourceTitle={sourceTarget?.title}
        onOpenSource={openSource}
      />
    </View>
  );
}
