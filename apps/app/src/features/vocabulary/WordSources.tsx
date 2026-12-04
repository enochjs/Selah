import React, { useState, type ReactNode } from "react";
import { View, Pressable, Linking } from "react-native";
import { Info, ChevronDown, ChevronUp } from "lucide-react-native";
import license from "@selah/content/dictionary-license.json";
import pronunciationLicense from "@selah/content/dictionary-pronunciations-license.json";
import type { DictionaryEntry } from "../../domain/dictionary";
import { useI18n } from "../../shared/i18n";
import { Txt } from "../../shared/ui";
import { useTheme } from "../../shared/theme-context";

export function WordSources({
  entry,
  leadingAction,
}: {
  entry: DictionaryEntry | null;
  leadingAction?: ReactNode;
}) {
  const { colors: c } = useTheme();
  const { bi } = useI18n();
  const [open, setOpen] = useState(false);
  const [showLicense, setShowLicense] = useState(false);
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: leadingAction ? "space-between" : "flex-start",
          gap: 16,
        }}
      >
        {leadingAction}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((value) => !value)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            minHeight: 44,
          }}
        >
          <Info size={13} color={c.textMuted} strokeWidth={1.6} />
          <Txt style={{ color: c.textMuted, fontSize: 13 }}>
            {bi("来源与说明", "Sources & details")}
          </Txt>
          <Chevron size={12} color={c.textMuted} />
        </Pressable>
      </View>
      {open && (
        <View style={{ gap: 10, paddingBottom: 14 }}>
          {!!entry && (
            <Txt style={{ fontSize: 13, color: c.textMuted, lineHeight: 20 }}>
              {entry.source}
              {entry.source === "ECDICT" ? " · MIT" : ""}
              {entry.language === "en"
                ? bi(" · 英文释义", " · English definition")
                : bi(" · 中文释义", " · Chinese definition")}
            </Txt>
          )}
          <Txt style={{ fontSize: 13, color: c.textMuted, lineHeight: 20 }}>
            {bi(
              "英美音标与发音按口音配对，优先播放词典录音；无录音时按对应口音使用内置或设备系统朗读。",
              "US and UK phonetics are paired by accent, preferring dictionary recordings and falling back to accent-matched bundled or device speech.",
            )}
          </Txt>
          {entry?.pronunciations?.some(
            (item) => item.accent === "us" || item.accent === "uk",
          ) && (
            <View style={{ gap: 4 }}>
              <Txt style={{ fontSize: 12, color: c.textMuted, lineHeight: 18 }}>
                {bi(
                  "离线英美音标来源（MIT）：ipa-dict (en_US) · Britfone",
                  "Offline US/UK IPA sources (MIT): ipa-dict (en_US) · Britfone",
                )}
              </Txt>
              {pronunciationLicense.sources.map((source) => (
                <Pressable
                  key={source.sourceUrl}
                  accessibilityRole="link"
                  style={{ minHeight: 44, justifyContent: "center" }}
                  onPress={() => {
                    void Linking.openURL(source.sourceUrl).catch(() => {});
                  }}
                >
                  <Txt style={{ color: c.primary, fontSize: 13 }}>
                    {source.name} ({source.license}) ↗
                  </Txt>
                </Pressable>
              ))}
            </View>
          )}
          {entry?.source === "ECDICT" && (
            <>
              <Pressable
                accessibilityRole="link"
                style={{ minHeight: 44, justifyContent: "center" }}
                onPress={() => {
                  void Linking.openURL(license.sourceUrl).catch(() => {});
                }}
              >
                <Txt style={{ color: c.primary, fontSize: 13 }}>
                  {bi("打开 ECDICT 来源网站 ↗", "Open ECDICT website ↗")}
                </Txt>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={{ minHeight: 44, justifyContent: "center" }}
                onPress={() => setShowLicense((value) => !value)}
              >
                <Txt style={{ color: c.primary, fontSize: 13 }}>
                  {showLicense
                    ? bi("收起授权全文", "Hide license")
                    : bi("在此展开 MIT 授权全文", "Expand MIT license here")}
                </Txt>
              </Pressable>
              {showLicense && (
                <Txt
                  selectable
                  style={{ fontSize: 13, color: c.textMuted, lineHeight: 19 }}
                >
                  {license.licenseText}
                </Txt>
              )}
            </>
          )}
          {entry?.attribution?.map((item) => (
            <Pressable
              key={item.url}
              accessibilityRole="link"
              style={{ minHeight: 44, justifyContent: "center" }}
              onPress={() => {
                void Linking.openURL(item.url).catch(() => {});
              }}
            >
              <Txt style={{ fontSize: 13, color: c.primary }}>
                {item.name} ↗
              </Txt>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
