import React from "react";
import { View } from "react-native";
import { ArrowLeft } from "lucide-react-native";
import { useI18n } from "../../shared/i18n";
import { fonts } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { IconButton, Txt } from "../../shared/ui";
import { NowPlayingButton } from "../audio/NowPlayingButton";

export function StudyHeader({
  title,
  progress,
  close,
}: {
  title: string;
  progress?: string;
  close: () => void;
}) {
  const { bi } = useI18n();
  const { colors: c } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 10,
        minHeight: 50,
        borderBottomWidth: 1,
        borderBottomColor: c.border,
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
      {!!progress && (
        <Txt style={{ color: c.textMuted, fontVariant: ["tabular-nums"] }}>
          {progress}
        </Txt>
      )}
      <NowPlayingButton />
    </View>
  );
}
