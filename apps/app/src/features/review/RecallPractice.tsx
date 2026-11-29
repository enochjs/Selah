import React from "react";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { Eye } from "lucide-react-native";
import type { ReviewRating, VocabularyWord } from "../../domain/models";
import { scheduleReview } from "../../domain/word-memory";
import type { RecallMode, StudySession } from "../../domain/word-study";
import { useAppStore } from "../../state/app-store";
import { useI18n } from "../../shared/i18n";
import { fonts } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Button, Panel, Txt } from "../../shared/ui";
import { useWordLookup } from "../vocabulary/useWordLookup";
import { WordDefinition } from "../vocabulary/WordDefinition";
import { WordPronunciationButton } from "../vocabulary/WordPronunciationButton";
import { StudyHeader } from "./StudyHeader";
import { StudyPassage } from "./StudyPassage";

export function RecallPractice({
  mode,
  session,
  word,
  now,
  close,
}: {
  mode: RecallMode;
  session: StudySession;
  word: VocabularyWord;
  now: Date;
  close: () => void;
}) {
  const { bi } = useI18n();
  const { colors: c } = useTheme();
  const { width, fontScale = 1 } = useWindowDimensions();
  const history = useAppStore((state) => state.reviews);
  const { cursor, revealed, steps } = session;
  const introducing = steps[cursor].kind === "study";
  const showing = introducing || revealed;
  const lookup = useWordLookup(word.word, showing, word.language);
  const stepCount = mode === "learn" ? steps.length / 2 : steps.length;
  const phaseIndex = introducing
    ? cursor
    : cursor - (mode === "learn" ? stepCount : 0);
  const progress = `${phaseIndex + 1} / ${stepCount}`;
  const progressRatio = stepCount > 0 ? phaseIndex / stepCount : 0;
  const canUndo = !introducing && Boolean(session.undo?.length);
  const fourUp = width >= 380 && fontScale < 1.25;
  const twoUp = width >= 300 && fontScale < 1.4;
  const label = introducing
    ? bi("认识新词", "Meet the word")
    : mode === "learn"
      ? bi("回忆新词", "Recall the new word")
      : bi("复习到期词", "Review due words");
  const answer = word.meaning.trim();

  function interval(rating: ReviewRating) {
    const next = scheduleReview(word, rating, now, history);
    if (next.interval >= 1)
      return bi(
        `${next.interval} 天后`,
        `${next.interval} ${next.interval === 1 ? "day" : "days"}`,
      );
    const minutes = Math.max(
      1,
      Math.round((Date.parse(next.dueAt) - now.getTime()) / 60_000),
    );
    return bi(`${minutes} 分钟后`, `${minutes} min`);
  }

  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <StudyHeader
        title={label}
        progress={progress}
        progressRatio={progressRatio}
        onUndo={
          canUndo ? () => useAppStore.getState().undoStudy(mode) : undefined
        }
        close={close}
      />
      <ScrollView
        key={`${cursor}:${showing}`}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: 12 }}
      >
        <Panel
          style={{
            width: "100%",
            maxWidth: 620,
            alignSelf: "center",
            padding: showing ? 16 : 22,
            gap: 12,
          }}
        >
          <View style={{ alignItems: "center", gap: 3, width: "100%" }}>
            <Txt
              accessibilityRole="header"
              style={{
                fontFamily: fonts.serif,
                fontSize: showing ? 33 : 40,
                color: c.primaryStrong,
                textAlign: "center",
                maxWidth: "100%",
              }}
            >
              {word.word}
            </Txt>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                flexWrap: "wrap",
                justifyContent: "center",
              }}
            >
              {!!lookup.entry?.phonetic && (
                <Txt style={{ color: c.textMuted, fontSize: 13 }}>
                  {lookup.entry.phonetic}
                </Txt>
              )}
              <WordPronunciationButton
                word={word.word}
                language={word.language}
                entry={lookup.entry}
                compact={width < 760 && showing}
              />
            </View>
          </View>
          {showing ? (
            <>
              {answer ? (
                <Txt
                  style={{
                    fontFamily: fonts.medium,
                    fontSize: 19,
                    lineHeight: 27,
                  }}
                >
                  {answer}
                </Txt>
              ) : (
                <WordDefinition {...lookup} showDetails={false} />
              )}
              {!!word.note && (
                <Txt
                  style={{ color: c.textMuted, fontSize: 13, lineHeight: 21 }}
                >
                  {word.note}
                </Txt>
              )}
              <StudyPassage key={word.id} word={word} />
            </>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={bi(
                "点击卡片揭晓释义",
                "Tap card to reveal meaning",
              )}
              onPress={() => useAppStore.getState().revealStudy(mode, cursor)}
              style={({ hovered, pressed }) => ({
                alignItems: "center",
                justifyContent: "center",
                minHeight: 88,
                paddingVertical: 24,
                paddingHorizontal: 14,
                marginTop: 4,
                gap: 6,
                borderRadius: 12,
                backgroundColor: hovered ? c.surfaceMuted : c.background,
                opacity: pressed ? 0.68 : 1,
              })}
            >
              <Txt
                style={{
                  color: c.text,
                  textAlign: "center",
                  fontSize: 14,
                }}
              >
                {bi(
                  "试着想起这个词在经文里的意思",
                  "Try to recall what this word means",
                )}
              </Txt>
              <Txt
                style={{
                  color: c.textMuted,
                  textAlign: "center",
                  fontSize: 12,
                }}
              >
                {bi(
                  "轻点卡片或下方按钮查看释义",
                  "Tap card or button below to reveal",
                )}
              </Txt>
            </Pressable>
          )}
        </Panel>
      </ScrollView>
      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: c.border,
          padding: 12,
          backgroundColor: c.background,
        }}
      >
        <View
          style={{ width: "100%", maxWidth: 620, alignSelf: "center", gap: 8 }}
        >
          {introducing ? (
            <Button
              onPress={() => useAppStore.getState().advanceStudy(mode, cursor)}
            >
              {bi("继续", "Continue")}
            </Button>
          ) : revealed ? (
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              {(
                [
                  ["again", bi("忘记了", "Forgot"), c.dangerSoft, c.danger],
                  [
                    "hard",
                    bi("勉强想起", "Hard recall"),
                    c.warningSoft,
                    c.warningText,
                  ],
                  ["good", bi("记得", "Remembered"), c.primary, c.onPrimary],
                  ["easy", bi("很轻松", "Easy"), c.surfaceMuted, c.text],
                ] as const
              ).map(([rating, text, backgroundColor, color]) => (
                <Pressable
                  key={rating}
                  accessibilityRole="button"
                  accessibilityLabel={text}
                  onPress={() =>
                    useAppStore.getState().gradeStudy(mode, cursor, rating)
                  }
                  style={({ pressed }) => ({
                    flexBasis: fourUp ? "22%" : twoUp ? "46%" : "100%",
                    flexGrow: 1,
                    minHeight: 54,
                    backgroundColor,
                    borderRadius: 11,
                    paddingHorizontal: 6,
                    paddingVertical: 6,
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 2,
                    opacity: pressed ? 0.72 : 1,
                  })}
                >
                  <Txt
                    style={{ color, fontFamily: fonts.medium, fontSize: 14 }}
                  >
                    {text}
                  </Txt>
                  <Txt style={{ color, fontSize: 12, opacity: 0.9 }}>
                    {interval(rating)}
                  </Txt>
                </Pressable>
              ))}
            </View>
          ) : (
            <Button
              icon={Eye}
              onPress={() => useAppStore.getState().revealStudy(mode, cursor)}
            >
              {bi("揭晓释义", "Reveal meaning")}
            </Button>
          )}
        </View>
      </View>
    </View>
  );
}
