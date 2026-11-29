import React from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { BookMarked, CalendarDays } from "lucide-react-native";
import { fonts, typeScale } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Txt } from "../../shared/ui";
import { useI18n } from "../../shared/i18n";

export function VocabularyTabs({
  active,
  wordsCount,
  dueCount,
}: {
  active: "words" | "review";
  wordsCount: number;
  dueCount: number;
}) {
  const { colors: c } = useTheme();
  const { bi } = useI18n();
  const tabs = [
    {
      id: "review",
      path: "/review",
      label: bi("今日记忆", "Today"),
      icon: CalendarDays,
      count: dueCount,
    },
    {
      id: "words",
      path: "/vocabulary",
      label: bi("生词本", "Word list"),
      icon: BookMarked,
      count: wordsCount,
    },
  ] as const;
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "center",
        padding: 10,
        borderBottomWidth: 1,
        borderBottomColor: c.border,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          padding: 3,
          borderRadius: 12,
          backgroundColor: c.surfaceMuted,
        }}
      >
        {tabs.map(({ id, path, label, icon: Icon, count }) => (
          <Pressable
            key={id}
            accessibilityRole="link"
            accessibilityLabel={label}
            accessibilityState={{ selected: active === id }}
            onPress={() => router.replace(path)}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              minHeight: 44,
              minWidth: 96,
              paddingHorizontal: 11,
              borderRadius: 9,
              backgroundColor: active === id ? c.surface : "transparent",
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Icon size={15} color={active === id ? c.primary : c.textMuted} />
            <Txt
              style={{
                fontSize: 12,
                fontFamily: active === id ? fonts.bold : fonts.regular,
                color: active === id ? c.primary : c.textMuted,
              }}
            >
              {label}
            </Txt>
            {count > 0 && (
              <Txt style={{ fontSize: typeScale.caption, color: c.textMuted }}>
                {count}
              </Txt>
            )}
          </Pressable>
        ))}
      </View>
    </View>
  );
}
