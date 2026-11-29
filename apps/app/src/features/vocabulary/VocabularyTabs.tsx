import React, { type ReactNode } from "react";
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
  leading,
  trailing,
}: {
  active: "words" | "review";
  wordsCount: number;
  dueCount: number;
  leading?: ReactNode;
  trailing?: ReactNode;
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
  const hasSides = leading !== undefined || trailing !== undefined;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: hasSides ? "space-between" : "center",
        paddingHorizontal: hasSides ? 8 : 12,
        paddingVertical: 8,
        minHeight: 60,
        borderBottomWidth: 1,
        borderBottomColor: c.border,
        backgroundColor: c.background,
        gap: 6,
      }}
    >
      {hasSides && (
        <View
          style={{
            minWidth: 44,
            alignItems: "flex-start",
            justifyContent: "center",
          }}
        >
          {leading}
        </View>
      )}
      <View
        style={{
          flexDirection: "row",
          padding: 3,
          borderRadius: 12,
          backgroundColor: c.surfaceMuted,
          flexShrink: 1,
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
              gap: 6,
              minHeight: 44,
              minWidth: 96,
              paddingHorizontal: 12,
              borderRadius: 9,
              backgroundColor: active === id ? c.surface : "transparent",
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Icon
              size={15}
              color={active === id ? c.primary : c.textMuted}
              strokeWidth={active === id ? 2 : 1.7}
            />
            <Txt
              style={{
                fontSize: 13,
                fontFamily: active === id ? fonts.bold : fonts.regular,
                color: active === id ? c.primaryStrong : c.textMuted,
              }}
            >
              {label}
            </Txt>
            {count > 0 && (
              <Txt
                style={{
                  fontSize: typeScale.caption,
                  color: active === id ? c.primary : c.textMuted,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {count}
              </Txt>
            )}
          </Pressable>
        ))}
      </View>
      {hasSides && (
        <View
          style={{
            minWidth: 44,
            alignItems: "flex-end",
            justifyContent: "center",
          }}
        >
          {trailing}
        </View>
      )}
    </View>
  );
}
