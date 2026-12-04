import React, { type PropsWithChildren } from "react";
import { View, ScrollView, Pressable, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import {
  ChevronRight,
  Download,
  Settings,
  ShieldCheck,
} from "lucide-react-native";
import { useShallow } from "zustand/react/shallow";
import { useAppStore } from "../../state/app-store";
import { readingFontSizes } from "../../domain/reading-appearance";
import { useI18n } from "../../shared/i18n";
import { fonts } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Txt, Panel } from "../../shared/ui";
import { SettingChoices } from "./SettingChoices";
import { ReadingComparisonSettings } from "./ReadingComparisonSettings";
import { ThemePicker } from "./ThemePicker";
import { ReadingPreview } from "./ReadingPreview";
import { ReadingFontPicker } from "./ReadingFontPicker";
import { useOfflineAudio } from "../downloads/OfflineAudioProvider";
import { UpdateSettingsRow } from "../updates/UpdateSettingsRow";

function SettingGroup({
  title,
  children,
}: PropsWithChildren<{ title: string }>) {
  const { colors: c } = useTheme();
  return (
    <View style={{ gap: 9 }}>
      <Txt
        accessibilityRole="header"
        style={{
          color: c.textMuted,
          fontFamily: fonts.medium,
          fontSize: 12,
          paddingLeft: 4,
        }}
      >
        {title}
      </Txt>
      <Panel style={{ paddingHorizontal: 16 }}>{children}</Panel>
    </View>
  );
}

function SettingRow({
  title,
  description,
  children,
  first = false,
  stacked = false,
}: PropsWithChildren<{
  title: string;
  description?: string;
  first?: boolean;
  stacked?: boolean;
}>) {
  const { colors: c } = useTheme();
  return (
    <View
      style={{
        borderTopWidth: first ? 0 : 1,
        borderColor: c.border,
        paddingVertical: 16,
        flexDirection: stacked ? "column" : "row",
        alignItems: stacked ? "stretch" : "center",
        gap: stacked ? 12 : 16,
      }}
    >
      <View style={{ flex: stacked ? undefined : 1, gap: 4 }}>
        <Txt style={{ fontFamily: fonts.medium, fontSize: 14 }}>{title}</Txt>
        {description && (
          <Txt style={{ color: c.textMuted, fontSize: 12, lineHeight: 17 }}>
            {description}
          </Txt>
        )}
      </View>
      {children}
    </View>
  );
}

export function SettingsScreen() {
  const { colors: c } = useTheme();
  const { bi, locale } = useI18n();
  const { width } = useWindowDimensions();
  const s = useAppStore(
    useShallow((state) => ({
      setLocale: state.setLocale,
      primaryLocale: state.primaryLocale,
      setPrimaryLocale: state.setPrimaryLocale,
      fontSize: state.fontSize,
      setFontSize: state.setFontSize,
      lineHeight: state.lineHeight,
      setLineHeight: state.setLineHeight,
      dailyGoal: state.dailyGoal,
      setDailyGoal: state.setDailyGoal,
      showHomeVocabulary: state.showHomeVocabulary,
      setShowHomeVocabulary: state.setShowHomeVocabulary,
    })),
  );
  const { state: offline, initializationError } = useOfflineAudio();
  const audioBytes = Object.values(offline.assets).reduce(
    (sum, asset) => sum + asset.size,
    0,
  );
  const audioSize = !offline.ready
    ? initializationError
      ? bi("暂时无法读取", "Unavailable")
      : bi("正在读取…", "Loading…")
    : audioBytes < 1024 * 1024 * 1024
      ? (audioBytes / 1024 / 1024).toFixed(1) + " MB"
      : (audioBytes / 1024 / 1024 / 1024).toFixed(2) + " GB";
  const languages = [
    { value: "zh", label: "中文" },
    { value: "en", label: "English" },
  ] as const;

  return (
    <ScrollView
      contentContainerStyle={{
        padding: width < 760 ? 20 : 35,
        paddingBottom: 32,
      }}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={{ maxWidth: 640, width: "100%", alignSelf: "center", gap: 24 }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Settings size={24} color={c.primary} strokeWidth={1.6} />
          <Txt style={{ fontFamily: fonts.medium, fontSize: 28 }}>
            {bi("设置", "Settings")}
          </Txt>
        </View>
        <Panel style={{ paddingHorizontal: 16 }}>
          <UpdateSettingsRow />
        </Panel>

        <SettingGroup title={bi("外观", "Appearance")}>
          <SettingRow title={bi("主题", "Theme")} first stacked>
            <ThemePicker />
          </SettingRow>
        </SettingGroup>

        <SettingGroup title={bi("语言", "Language")}>
          <SettingRow title={bi("界面语言", "Interface language")} first>
            <SettingChoices
              label={bi("界面语言", "Interface language")}
              value={locale}
              options={languages}
              onChange={s.setLocale}
              compact
            />
          </SettingRow>
          <SettingRow
            title={bi("主读语言", "Reading language")}
            description={bi("朗读也使用此语言", "Also used for narration")}
          >
            <SettingChoices
              label={bi("主读语言", "Reading language")}
              value={s.primaryLocale}
              options={languages}
              onChange={s.setPrimaryLocale}
              compact
            />
          </SettingRow>
          <View
            style={{
              borderTopWidth: 1,
              borderColor: c.border,
              paddingVertical: 8,
            }}
          >
            <ReadingComparisonSettings />
          </View>
        </SettingGroup>

        <SettingGroup title={bi("阅读", "Reading")}>
          <SettingRow title={bi("中文字体", "Chinese font")} first stacked>
            <ReadingFontPicker language="zh" />
          </SettingRow>
          <SettingRow title={bi("英文字体", "English font")} stacked>
            <ReadingFontPicker language="en" />
          </SettingRow>
          <SettingRow title={bi("经文字号", "Text size")} stacked>
            <SettingChoices
              label={bi("经文字号", "Text size")}
              value={s.fontSize}
              options={readingFontSizes.map((size) => ({
                value: size,
                label: String(size),
              }))}
              onChange={s.setFontSize}
            />
          </SettingRow>
          <SettingRow title={bi("经文行距", "Line spacing")} stacked>
            <SettingChoices
              label={bi("经文行距", "Line spacing")}
              value={s.lineHeight}
              options={[
                { value: 1.4, label: bi("紧凑", "Compact") },
                { value: 1.6, label: bi("标准", "Standard") },
                { value: 1.8, label: bi("宽松", "Relaxed") },
              ]}
              onChange={s.setLineHeight}
            />
          </SettingRow>
          <SettingRow title={bi("阅读预览", "Reading preview")} stacked>
            <ReadingPreview />
          </SettingRow>
        </SettingGroup>

        <SettingGroup title={bi("学习与存储", "Learning & storage")}>
          <SettingRow
            title={bi("每日回顾词数", "Words to review each day")}
            first
            stacked
          >
            <SettingChoices
              label={bi("每日回顾词数", "Words to review each day")}
              value={s.dailyGoal}
              options={[5, 10, 15, 20, 30].map((goal) => ({
                value: goal,
                label: String(goal),
              }))}
              onChange={s.setDailyGoal}
            />
          </SettingRow>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel={bi(
              "在首页显示今日记忆",
              "Show vocabulary on Home",
            )}
            aria-checked={s.showHomeVocabulary}
            onPress={() => s.setShowHomeVocabulary(!s.showHomeVocabulary)}
            style={({ pressed }) => ({
              minHeight: 56,
              borderTopWidth: 1,
              borderColor: c.border,
              paddingVertical: 14,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              opacity: pressed ? 0.65 : 1,
            })}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <Txt style={{ fontFamily: fonts.medium, fontSize: 14 }}>
                {bi("在首页显示今日记忆", "Show vocabulary on Home")}
              </Txt>
              <Txt style={{ color: c.textMuted, fontSize: 12, lineHeight: 17 }}>
                {bi(
                  "收藏生词后在首页显示今日记忆卡片",
                  "Show today’s vocabulary card on Home after saving words",
                )}
              </Txt>
            </View>
            <View
              style={{
                width: 44,
                height: 26,
                padding: 3,
                borderRadius: 13,
                borderWidth: 1,
                borderColor: s.showHomeVocabulary ? c.primary : c.textMuted,
                backgroundColor: s.showHomeVocabulary
                  ? c.primary
                  : c.surfaceMuted,
                alignItems: s.showHomeVocabulary ? "flex-end" : "flex-start",
              }}
            >
              <View
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 9,
                  backgroundColor: s.showHomeVocabulary
                    ? c.surface
                    : c.textMuted,
                }}
              />
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={bi(
              "管理离线音频与存储空间",
              "Manage offline audio and storage",
            )}
            onPress={() => router.push("/downloads")}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              borderTopWidth: 1,
              borderColor: c.border,
              paddingVertical: 18,
              opacity: pressed ? 0.65 : 1,
            })}
          >
            <Download size={19} color={c.primary} strokeWidth={1.6} />
            <View style={{ flex: 1, gap: 5 }}>
              <Txt style={{ fontFamily: fonts.medium }}>
                {bi("离线音频", "Offline audio")}
              </Txt>
              <Txt style={{ color: c.textMuted, fontSize: 12 }}>
                {bi("已用空间", "Storage used")} · {audioSize}
              </Txt>
            </View>
            <ChevronRight size={18} color={c.textMuted} strokeWidth={1.5} />
          </Pressable>
        </SettingGroup>

        <View style={{ flexDirection: "row", gap: 9, paddingHorizontal: 4 }}>
          <ShieldCheck
            size={16}
            color={c.textMuted}
            strokeWidth={1.5}
            style={{ marginTop: 2 }}
          />
          <View style={{ flex: 1, gap: 6 }}>
            <Txt style={{ color: c.textMuted, fontSize: 12 }}>
              {bi(
                "学习记录仅保存在此设备",
                "Your learning stays on this device",
              )}
            </Txt>
            <Txt style={{ color: c.textMuted, fontSize: 12, lineHeight: 19 }}>
              {bi(
                "无需注册。换机或卸载前，可在「我的 → 备份与恢复」导出全部生词、收藏与歌单。",
                "No account needed. Before switching devices or uninstalling, export your words, bookmarks, and playlists in Backup & restore.",
              )}
            </Txt>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
