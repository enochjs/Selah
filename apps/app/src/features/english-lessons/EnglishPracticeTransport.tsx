import Slider from "@react-native-community/slider";
import {
  Maximize,
  Minimize,
  Pause,
  Play,
  Repeat2,
  SkipForward,
} from "lucide-react-native";
import type { ReactNode } from "react";
import { Modal, Pressable, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { lessonTime } from "../../domain/english-lessons";
import { useI18n } from "../../shared/i18n";
import { useTheme } from "../../shared/theme-context";
import { Txt } from "../../shared/ui";

type PracticeTransportProps = {
  children: ReactNode;
  time: number;
  duration: number;
  ready: boolean;
  playing: boolean;
  expanded: boolean;
  canAdvance: boolean;
  nextLabel: string;
  onTogglePlayback: () => void;
  onRepeat: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onToggleExpanded: () => void;
};

export function EnglishPracticeTransport({
  children,
  time,
  duration,
  ready,
  playing,
  expanded,
  canAdvance,
  nextLabel,
  onTogglePlayback,
  onRepeat,
  onNext,
  onSeek,
  onToggleExpanded,
}: PracticeTransportProps) {
  const { bi } = useI18n();
  const { colors: c } = useTheme();
  const { height } = useWindowDimensions();
  const caption = (
    <Txt
      style={{
        color: c.onScripture,
        fontSize: 12,
        fontVariant: ["tabular-nums"],
      }}
    >
      {lessonTime(time)} / {lessonTime(duration)}
    </Txt>
  );
  const controls = [
    {
      label: playing ? bi("暂停", "Pause") : bi("播放", "Play"),
      Icon: playing ? Pause : Play,
      disabled: !ready,
      action: onTogglePlayback,
    },
    {
      label: bi("重复当前段", "Repeat current segment"),
      Icon: Repeat2,
      disabled: !ready,
      action: onRepeat,
    },
    {
      label: nextLabel,
      Icon: SkipForward,
      disabled: !ready || !canAdvance,
      action: onNext,
    },
  ];
  const ExpandIcon = expanded ? Minimize : Maximize;
  const frame = (
    <View
      style={{
        width: "100%",
        maxWidth: expanded
          ? (Math.max(200, height - 106) * 16) / 9 + 56
          : undefined,
        alignSelf: "center",
        borderRadius: 16,
        overflow: "hidden",
        backgroundColor: "#0C1720",
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ flex: 1 }}>{children}</View>
        <View
          style={{
            width: 54,
            alignSelf: "stretch",
            paddingVertical: 5,
            alignItems: "center",
            justifyContent: "center",
            gap: 4,
          }}
        >
          {controls.map(({ label, Icon, disabled, action }) => (
            <Pressable
              key={Icon === Pause || Icon === Play ? "playback" : label}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={action}
              style={({ pressed }) => ({
                width: 44,
                height: 44,
                borderRadius: 22,
                borderWidth: 1,
                borderColor: c.scriptureDivider,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: c.mediaOverlay,
                opacity: disabled ? 0.32 : pressed ? 0.65 : 1,
              })}
            >
              <Icon
                color={c.onScripture}
                size={21}
                strokeWidth={1.8}
                aria-hidden
              />
            </Pressable>
          ))}
        </View>
      </View>
      <View
        style={{
          minHeight: 46,
          flexDirection: "row",
          alignItems: "center",
          gap: 9,
          borderTopWidth: 1,
          borderColor: c.scriptureDivider,
          paddingLeft: 12,
          paddingRight: 5,
        }}
      >
        {caption}
        <Slider
          accessibilityLabel={bi("视频进度", "Video position")}
          style={{ flex: 1, height: 44 }}
          minimumValue={0}
          maximumValue={duration}
          value={time}
          disabled={!ready}
          minimumTrackTintColor="#DCC38B"
          maximumTrackTintColor="#52666A"
          thumbTintColor={c.onScripture}
          onSlidingComplete={onSeek}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            expanded
              ? bi("退出全屏", "Exit fullscreen")
              : bi("全屏", "Fullscreen")
          }
          onPress={onToggleExpanded}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.65 : 1,
          })}
        >
          <ExpandIcon color={c.onScripture} size={19} aria-hidden />
        </Pressable>
      </View>
    </View>
  );

  return expanded ? (
    <Modal onRequestClose={onToggleExpanded} presentationStyle="fullScreen">
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: "#0C1720",
          justifyContent: "center",
        }}
      >
        {frame}
      </SafeAreaView>
    </Modal>
  ) : (
    frame
  );
}
