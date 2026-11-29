import React from "react";
import { View } from "react-native";
import { ArrowLeft, Undo2 } from "lucide-react-native";
import { useI18n } from "../../shared/i18n";
import { fonts } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { IconButton, Txt } from "../../shared/ui";
import { NowPlayingButton } from "../audio/NowPlayingButton";

export function StudyHeader({
  title,
  progress,
  progressRatio,
  onUndo,
  close,
}: {
  title: string;
  progress?: string;
  progressRatio?: number;
  onUndo?: () => void;
  close: () => void;
}) {
  const { bi } = useI18n();
  const { colors: c } = useTheme();
  const clamped =
    progressRatio === undefined
      ? null
      : Math.max(0, Math.min(1, progressRatio));
  return (
    <View
      style={{
        borderBottomWidth: clamped === null ? 1 : 0,
        borderBottomColor: c.border,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: 10,
          minHeight: 50,
        }}
      >
        <IconButton
          icon={ArrowLeft}
          label={bi("返回今日记忆", "Back to today’s vocabulary")}
          onPress={close}
        />
        <Txt
          accessibilityRole="header"
          style={{ flex: 1, fontFamily: fonts.medium }}
        >
          {title}
        </Txt>
        {onUndo && (
          <IconButton
            icon={Undo2}
            label={bi("撤销上一词", "Undo last rating")}
            onPress={onUndo}
            size={18}
          />
        )}
        {!!progress && (
          <Txt style={{ color: c.textMuted, fontVariant: ["tabular-nums"] }}>
            {progress}
          </Txt>
        )}
        <NowPlayingButton />
      </View>
      {clamped !== null && (
        <View
          style={{
            height: 3,
            backgroundColor: c.border,
            width: "100%",
            overflow: "hidden",
          }}
        >
          <View
            style={{
              height: "100%",
              width: `${Math.round(clamped * 100)}%`,
              backgroundColor: c.primary,
            }}
          />
        </View>
      )}
    </View>
  );
}
