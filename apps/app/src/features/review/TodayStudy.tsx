import React, { useState } from "react";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Settings2,
} from "lucide-react-native";
import { router } from "expo-router";
import { useAppStore } from "../../state/app-store";
import { forecast, localDateKey } from "../../domain/vocabulary";
import {
  getStudyPlan,
  latestRetainedWord,
  STUDY_BATCH_SIZE,
  type StudyMode,
} from "../../domain/word-study";
import { formatStudyDate } from "../vocabulary/study-date";
import { useI18n } from "../../shared/i18n";
import { useTheme } from "../../shared/theme-context";
import { fonts } from "../../shared/theme";
import { Button, Dialog, Panel, Txt } from "../../shared/ui";
import { WordDialog, type WordSelection } from "../vocabulary/WordDialog";

export function TodayStudy({
  now,
  start,
}: {
  now: Date;
  start: (mode: StudyMode) => void;
}) {
  const { bi, locale } = useI18n();
  const { colors: c } = useTheme();
  const { width, fontScale = 1 } = useWindowDimensions();
  const words = useAppStore((s) => s.words);
  const reviews = useAppStore((s) => s.reviews);
  const goal = useAppStore((s) => s.dailyGoal);
  const sessions = useAppStore((s) => s.studySessions);
  const pending = useAppStore((s) => s.pendingSpellingIds);
  const spellings = useAppStore((s) => s.spellingAttempts);
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalDraft, setGoalDraft] = useState(goal);
  const [progressOpen, setProgressOpen] = useState(false);
  const [selection, setSelection] = useState<WordSelection | null>(null);
  const plan = getStudyPlan(words, reviews, goal, now);
  const retained = latestRetainedWord(words, reviews);
  const today = localDateKey(now);
  const todayReviews = new Set(
    reviews
      .filter(
        (record) =>
          record.rating !== "again" &&
          localDateKey(new Date(record.at)) === today,
      )
      .map((record) => record.wordId),
  ).size;
  const todaySpelling = new Set(
    spellings
      .filter(
        (record) =>
          record.status === "independent" &&
          localDateKey(new Date(record.at)) === today,
      )
      .map((record) => record.wordId),
  ).size;
  const completedRecall = (mode: "review" | "learn") => {
    const session = sessions[mode];
    return session && session.cursor >= session.steps.length;
  };
  const reviewLabel = completedRecall("review")
    ? bi("继续复习小结", "Continue review recap")
    : sessions.review
      ? bi("继续复习", "Resume review")
      : bi("复习到期词", "Review due words");
  const learnLabel = completedRecall("learn")
    ? bi("继续学词小结", "Continue learning recap")
    : sessions.learn
      ? bi("继续学词", "Resume learning")
      : bi("学新词", "Learn new words");

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{
        paddingHorizontal: width < 760 ? 16 : 28,
        paddingVertical: 18,
        paddingBottom: 28,
      }}
    >
      <View
        style={{ width: "100%", maxWidth: 620, alignSelf: "center", gap: 16 }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <Txt
            accessibilityRole="header"
            style={{ fontFamily: fonts.medium, fontSize: 16, color: c.text }}
          >
            {formatStudyDate(now, locale, "day")}
          </Txt>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={bi("设置每日计划", "Set daily plan")}
            onPress={() => {
              setGoalDraft(useAppStore.getState().dailyGoal);
              setGoalOpen(true);
            }}
            style={({ hovered, pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              minHeight: 44,
              paddingHorizontal: 12,
              borderRadius: 10,
              backgroundColor: hovered ? c.primarySoft : c.surfaceMuted,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Settings2 size={14} color={c.primary} strokeWidth={1.8} />
            <Txt style={{ color: c.primaryStrong, fontSize: 13 }}>
              {bi(`每日 ${goal} 新词`, `${goal} new / day`)}
            </Txt>
          </Pressable>
        </View>
        <Panel style={{ backgroundColor: c.primarySoft, padding: 16, gap: 14 }}>
          <View
            style={{
              flexDirection:
                width >= 350 && fontScale < 1.35 ? "row" : "column",
              gap: 14,
            }}
          >
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt style={{ color: c.textMuted, fontSize: 13 }}>
                {bi("到期复习", "Due for review")}
              </Txt>
              <Txt
                style={{
                  color: c.primaryStrong,
                  fontSize: 32,
                  fontFamily: fonts.serif,
                }}
              >
                {plan.review.length}
                <Txt style={{ fontSize: 14 }}>{bi(" 词", " words")}</Txt>
              </Txt>
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Txt style={{ color: c.textMuted, fontSize: 13 }}>
                {bi("今日可学", "New today")}
              </Txt>
              <Txt
                style={{
                  color: c.primaryStrong,
                  fontSize: 32,
                  fontFamily: fonts.serif,
                }}
              >
                {plan.newWords.length}
                <Txt style={{ fontSize: 14 }}>{bi(" 词", " words")}</Txt>
              </Txt>
            </View>
          </View>
          {(plan.review.length > 0 || sessions.review) && (
            <Button icon={ArrowRight} onPress={() => start("review")}>
              {reviewLabel}
            </Button>
          )}
          {(plan.newWords.length > 0 || sessions.learn) && (
            <Button
              secondary={plan.review.length > 0 || !!sessions.review}
              onPress={() => start("learn")}
            >
              {learnLabel}
            </Button>
          )}
          {plan.review.length > STUDY_BATCH_SIZE && (
            <Txt style={{ color: c.textMuted, fontSize: 13 }}>
              {bi(
                `每组 ${STUDY_BATCH_SIZE} 词，可接着复习剩余单词。`,
                `Do ${STUDY_BATCH_SIZE} words at a time and continue with the rest when ready.`,
              )}
            </Txt>
          )}
          {plan.relearning.length > 0 && (
            <Txt style={{ color: c.textMuted, fontSize: 13 }}>
              {bi(
                `其中 ${plan.relearning.length} 词可重练`,
                `Includes ${plan.relearning.length} to relearn`,
              )}
            </Txt>
          )}
          {!!plan.nextRelearning && (
            <Txt style={{ color: c.textMuted, fontSize: 13 }}>
              {bi("下一次重练", "Next relearning step")} ·{" "}
              {formatStudyDate(new Date(plan.nextRelearning), locale, "time")}
            </Txt>
          )}
          {!plan.review.length &&
            !plan.newWords.length &&
            !plan.nextRelearning &&
            !sessions.review &&
            !sessions.learn &&
            (words.length ? (
              <Txt style={{ color: c.textMuted }}>
                {bi("今天的学习已完成。", "You’re caught up for today.")}
              </Txt>
            ) : (
              <Button icon={BookOpen} onPress={() => router.push("/bible")}>
                {bi("去经文里收藏单词", "Save words from Scripture")}
              </Button>
            ))}
        </Panel>
        {(plan.learnedToday > 0 || todayReviews > 0 || todaySpelling > 0) && (
          <Txt style={{ color: c.textMuted, lineHeight: 23 }}>
            {bi(
              `今天新学 ${plan.learnedToday} 词 · 想起 ${todayReviews} 词 · 独立拼对 ${todaySpelling} 词`,
              `Today: ${plan.learnedToday} new · ${todayReviews} recalled · ${todaySpelling} spelled independently`,
            )}
          </Txt>
        )}
        {(pending.length > 0 || sessions.spelling) && (
          <Button secondary onPress={() => start("spelling")}>
            {sessions.spelling
              ? bi("继续拼写", "Resume spelling")
              : bi(
                  `重练拼写 · ${pending.length} 词`,
                  `Retry spelling · ${pending.length} words`,
                )}
          </Button>
        )}
        {retained && (
          <Pressable
            accessibilityRole="button"
            onPress={() => setSelection(retained.word)}
            style={{ paddingVertical: 10, gap: 4, minHeight: 52 }}
          >
            <Txt style={{ color: c.textMuted, fontSize: 13 }}>
              {bi("最近隔天想起", "Recently recalled across days")}
            </Txt>
            <View
              style={{
                flexDirection: "row",
                alignItems: "baseline",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              <Txt
                style={{
                  fontFamily: fonts.serif,
                  color: c.primaryStrong,
                  fontSize: 21,
                }}
              >
                {retained.word.word}
              </Txt>
              <Txt style={{ color: c.textMuted, fontSize: 13 }}>
                {bi(
                  `间隔 ${retained.days} 天后仍记得`,
                  `Recalled after ${retained.days} ${retained.days === 1 ? "day" : "days"}`,
                )}
              </Txt>
            </View>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: progressOpen }}
          onPress={() => setProgressOpen(!progressOpen)}
          style={{
            minHeight: 48,
            borderTopWidth: 1,
            borderTopColor: c.border,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
          }}
        >
          <Txt style={{ fontFamily: fonts.medium }}>
            {bi("学习进度", "Study progress")}
          </Txt>
          {progressOpen ? (
            <ChevronUp size={17} color={c.primary} />
          ) : (
            <ChevronDown size={17} color={c.primary} />
          )}
        </Pressable>
        {progressOpen && (
          <View style={{ gap: 10, paddingBottom: 8 }}>
            <View style={{ gap: 5 }}>
              <Txt style={{ fontFamily: fonts.medium }}>
                {bi("未来七天到期", "Due over the next seven days")}
              </Txt>
              {forecast(plan.scheduled, now).map(({ date, count }) => (
                <View
                  key={localDateKey(date)}
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <Txt style={{ color: c.textMuted }}>
                    {formatStudyDate(date, locale, "day")}
                  </Txt>
                  <Txt>{count}</Txt>
                </View>
              ))}
            </View>
            <View style={{ gap: 5 }}>
              <Txt style={{ fontFamily: fonts.medium }}>
                {bi("过去七天回顾", "Reviews in the last seven days")}
              </Txt>
              {Array.from({ length: 7 }, (_, index) => {
                const date = new Date(now);
                date.setDate(date.getDate() - index);
                const key = localDateKey(date);
                const count = new Set(
                  reviews
                    .filter(({ at }) => localDateKey(new Date(at)) === key)
                    .map(({ wordId }) => wordId),
                ).size;
                return (
                  <View
                    key={key}
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <Txt style={{ color: c.textMuted }}>
                      {formatStudyDate(date, locale, "day")}
                    </Txt>
                    <Txt>{count}</Txt>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </View>
      <WordDialog
        selection={selection}
        onClose={() => setSelection(null)}
        showMemory
      />
      <Dialog
        visible={goalOpen}
        onClose={() => setGoalOpen(false)}
        title={bi("每日新词上限", "Daily new-word limit")}
        presentation={width < 760 ? "bottom" : "center"}
        heightMode="content"
        footer={
          <View style={{ padding: 16, gap: 8 }}>
            <Button
              icon={Check}
              onPress={() => {
                useAppStore.getState().setDailyGoal(goalDraft);
                setGoalOpen(false);
              }}
            >
              {bi("保存计划", "Save plan")}
            </Button>
            <Button secondary onPress={() => setGoalOpen(false)}>
              {bi("取消", "Cancel")}
            </Button>
          </View>
        }
      >
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={bi("每日新词上限", "Daily new-word limit")}
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 8,
            paddingBottom: 12,
          }}
        >
          {[5, 10, 15, 20, 30].map((value) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={`${value} ${bi("词 / 天", "/ day")}`}
              accessibilityState={{ checked: goalDraft === value }}
              aria-checked={goalDraft === value}
              onPress={() => setGoalDraft(value)}
              style={{
                flexGrow: 1,
                minHeight: 44,
                padding: 8,
                justifyContent: "center",
                alignItems: "center",
                borderRadius: 8,
                backgroundColor:
                  goalDraft === value ? c.primary : c.surfaceMuted,
              }}
            >
              <Txt
                style={{ color: goalDraft === value ? c.onPrimary : c.text }}
              >
                {value} {bi("词 / 天", "/ day")}
              </Txt>
            </Pressable>
          ))}
        </View>
      </Dialog>
    </ScrollView>
  );
}
