import { useMemo } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import {
  summarizeOfflineProgress,
  type OfflineAudioTab,
} from "../../domain/offline-audio-selection";
import { useI18n } from "../../shared/i18n";
import { fonts } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Txt } from "../../shared/ui";
import { useOfflineAudio } from "./OfflineAudioProvider";
import { useOfflineAudioTabLabels } from "./OfflineAudioTabs";

export function DownloadProgressTrack({
  value,
  label,
}: {
  value: number;
  label: string;
}) {
  const { colors: c } = useTheme();
  const percent = Math.min(100, Math.max(0, value * 100));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }}
      style={{
        height: 4,
        borderRadius: 3,
        backgroundColor: c.surfaceMuted,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          width: `${percent}%`,
          height: "100%",
          backgroundColor: c.primary,
        }}
      />
    </View>
  );
}

export function OfflineDownloadProgressBar({
  canSelect,
  onSelect,
}: {
  canSelect: (tab: OfflineAudioTab) => boolean;
  onSelect: (tab: OfflineAudioTab) => void;
}) {
  const { bi } = useI18n();
  const { colors: c } = useTheme();
  const { width, fontScale = 1 } = useWindowDimensions();
  const labels = useOfflineAudioTabLabels();
  const { state } = useOfflineAudio();
  const { categories, value } = useMemo(
    () => summarizeOfflineProgress(state),
    [state],
  );
  const first = categories[0];
  if (!first) return null;

  const compact = categories.length > 1 && (width - 40) / fontScale < 390;
  const shortLabels = {
    hymns: labels.hymns,
    zh: bi("中文", "ZH"),
    en: bi("英文", "EN"),
  };
  const title = bi("正在下载", "Downloading");
  const progressLabel = bi("下载总进度", "Overall download progress");
  const countLabel = (category: (typeof categories)[number]) =>
    `${labels[category.tab]} ${category.complete}/${category.total}`;
  const disabled = !canSelect(first.tab);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, ...categories.map(countLabel)].join(" · ")}
      accessibilityHint={bi(
        `前往${labels[first.tab]}`,
        `Open ${labels[first.tab]}`,
      )}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => onSelect(first.tab)}
      style={({ pressed }) => ({
        minHeight: 44,
        justifyContent: "center",
        gap: 6,
        paddingVertical: 7,
        opacity: pressed ? 0.65 : 1,
      })}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 4 }}>
        <Txt
          style={{ color: c.primary, fontFamily: fonts.medium, fontSize: 12 }}
        >
          {title}
        </Txt>
        {categories.map(({ tab, complete, total }) => (
          <Txt key={tab} style={{ color: c.textMuted, fontSize: 12 }}>
            · {compact ? shortLabels[tab] : labels[tab]} {complete}/{total}
          </Txt>
        ))}
      </View>
      <DownloadProgressTrack value={value} label={progressLabel} />
    </Pressable>
  );
}
