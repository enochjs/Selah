import React from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";
import type { VocabularyWord } from "../../domain/models";
import {
  memoryCurve,
  recallProbability,
  TARGET_RECALL,
} from "../../domain/word-memory";
import { useI18n } from "../../shared/i18n";
import { useNow } from "../../shared/useNow";
import { fonts } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Txt } from "../../shared/ui";
import { formatStudyDate } from "./study-date";

export function WordMemoryPanel({ word }: { word: VocabularyWord }) {
  const { colors: c } = useTheme();
  const { locale, bi } = useI18n();
  const now = useNow();
  const curve = memoryCurve(word, now);
  const probability = recallProbability(word, now);
  const due = new Date(word.dueAt);
  const date = (value: Date) => formatStudyDate(value, locale, "scheduled");
  const nextReview =
    due <= now ? bi("现在可复习", "Ready to review") : date(due);
  const minimum = Math.min(
    0.8,
    Math.floor((curve?.points.at(-1)?.probability ?? 0.8) * 10) / 10,
  );
  const x = (fraction: number) => 8 + fraction * 264;
  const y = (chance: number) => 8 + ((1 - chance) / (1 - minimum)) * 67;
  const path = curve?.points
    .map(
      ({ fraction, probability }, index) =>
        `${index ? "L" : "M"}${x(fraction)} ${y(probability)}`,
    )
    .join(" ");
  return (
    <View
      style={{
        marginTop: 18,
        padding: 14,
        borderRadius: 12,
        backgroundColor: c.primarySoft,
        gap: 8,
      }}
    >
      <Txt
        accessibilityRole="header"
        style={{ fontFamily: fonts.medium, fontSize: 16 }}
      >
        {bi("记忆曲线", "Memory curve")}
      </Txt>
      {curve && probability !== null ? (
        <>
          <Txt style={{ color: c.primaryStrong }}>
            {bi(
              `预计回忆概率 ${Math.round(probability * 100)}%`,
              `Estimated recall ${Math.round(probability * 100)}%`,
            )}
          </Txt>
          <Svg
            width="100%"
            height={85}
            viewBox="0 0 280 83"
            accessible
            accessibilityLabel={bi(
              "上次回顾至下次复习的预计回忆概率",
              "Estimated recall since the last review",
            )}
          >
            <Line
              x1={8}
              x2={272}
              y1={y(TARGET_RECALL)}
              y2={y(TARGET_RECALL)}
              stroke={c.primary}
              opacity={0.45}
              strokeDasharray="4 4"
            />
            <Path d={path} fill="none" stroke={c.primary} strokeWidth={2.5} />
            <Circle
              cx={x(curve.todayFraction)}
              cy={y(probability)}
              r={4}
              fill={c.primaryStrong}
            />
            <Line
              x1={x(curve.dueFraction)}
              x2={x(curve.dueFraction)}
              y1={8}
              y2={76}
              stroke={c.primary}
              opacity={0.35}
            />
          </Svg>
          <Txt style={{ color: c.textMuted, fontSize: 12 }}>
            {bi(
              `上次 ${date(new Date(word.memory!.lastReview))} · 目标 90%`,
              `Last review ${date(new Date(word.memory!.lastReview))} · 90% target`,
            )}
          </Txt>
        </>
      ) : (
        <Txt style={{ color: c.textMuted }}>
          {bi(
            "下一次回忆评分后生成曲线。",
            "A curve appears after your next recall rating.",
          )}
        </Txt>
      )}
      {word.memory || word.repetitions || word.interval || word.ease < 2.5 ? (
        <Txt style={{ fontFamily: fonts.medium }}>
          {bi(`下次复习 · ${nextReview}`, `Next review · ${nextReview}`)}
        </Txt>
      ) : null}
    </View>
  );
}
