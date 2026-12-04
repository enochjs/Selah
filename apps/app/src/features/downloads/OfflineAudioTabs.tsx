import { View } from "react-native";
import {
  offlineAudioTabs,
  type OfflineAudioTab,
} from "../../domain/offline-audio-selection";
import { useI18n } from "../../shared/i18n";
import { useTheme } from "../../shared/theme-context";
import { Pill } from "../../shared/ui";

export function useOfflineAudioTabLabels() {
  const { bi } = useI18n();
  return {
    hymns: bi("诗歌", "Songs"),
    zh: bi("中文圣经", "Chinese Bible"),
    en: bi("英文圣经", "English Bible"),
  };
}

export function OfflineAudioTabs({
  selected,
  canSelect,
  onSelect,
}: {
  selected: OfflineAudioTab;
  canSelect: (tab: OfflineAudioTab) => boolean;
  onSelect: (tab: OfflineAudioTab) => void;
}) {
  const { colors: c } = useTheme();
  const { bi } = useI18n();
  const labels = useOfflineAudioTabLabels();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={bi("离线音频分类", "Offline audio categories")}
      style={{
        flexDirection: "row",
        gap: 4,
        padding: 4,
        borderRadius: 12,
        backgroundColor: c.surfaceMuted,
      }}
    >
      {offlineAudioTabs.map((tab) => (
        <Pill
          key={tab}
          tab
          active={tab === selected}
          disabled={!canSelect(tab)}
          onPress={() => onSelect(tab)}
          style={{ flex: 1, paddingHorizontal: 4 }}
        >
          {labels[tab]}
        </Pill>
      ))}
    </View>
  );
}
