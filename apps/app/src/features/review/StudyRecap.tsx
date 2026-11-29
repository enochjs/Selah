import React from "react";
import { ScrollView, View } from "react-native";
import type { VocabularyWord } from "../../domain/models";
import {
  canSpell,
  type StudyMode,
  type StudySession,
} from "../../domain/word-study";
import { useAppStore } from "../../state/app-store";
import { useI18n } from "../../shared/i18n";
import { fonts } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Button, Panel, Txt } from "../../shared/ui";
import { formatStudyDate } from "../vocabulary/study-date";
import { StudyHeader } from "./StudyHeader";

export function StudyRecap({
  mode,
  session,
  words,
  close,
}: {
  mode: StudyMode;
  session: StudySession;
  words: VocabularyWord[];
  close: () => void;
}) {
  const { bi, locale } = useI18n();
  const { colors: c } = useTheme();
  const spelling = session.spelling;
  const entries = Object.entries(session.ratings);
  const byId = new Map(words.map((word) => [word.id, word]));
  const missed = entries.filter(([, rating]) => rating === "again");
  const spellable = (id: string) => {
    const word = byId.get(id);
    return word ? canSpell(word) : false;
  };
  const allCount = entries.filter(([id]) => spellable(id)).length;
  const missedCount = missed.filter(([id]) => spellable(id)).length;
  const title = spelling
    ? bi("拼写小结", "Spelling recap")
    : mode === "learn"
      ? bi("学词小结", "Learning recap")
      : bi("复习小结", "Review recap");

  function finish(later = false) {
    useAppStore.getState().finishStudy(mode, later);
    close();
  }

  const canUndo =
    !spelling && mode !== "spelling" && Boolean(session.undo?.length);

  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <StudyHeader
        title={title}
        progressRatio={1}
        onUndo={
          canUndo && mode !== "spelling"
            ? () => useAppStore.getState().undoStudy(mode)
            : undefined
        }
        close={close}
      />
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <View
          style={{ maxWidth: 620, width: "100%", alignSelf: "center", gap: 16 }}
        >
          <Panel
            style={{ backgroundColor: c.primarySoft, padding: 18, gap: 10 }}
          >
            <Txt
              accessibilityRole="header"
              style={{ fontFamily: fonts.medium, fontSize: 24 }}
            >
              {spelling
                ? bi("本轮拼写完成", "Spelling round complete")
                : bi("本轮回忆完成", "Recall round complete")}
            </Txt>
            {entries.length > 0 && (
              <Txt>
                {bi(
                  `想起 ${entries.length - missed.length} 词 · 忘记 ${missed.length} 词`,
                  `${entries.length - missed.length} recalled · ${missed.length} forgotten`,
                )}
              </Txt>
            )}
            {spelling && (
              <Txt>
                {bi(
                  `独立拼对 ${spelling.mastered.length} 词 · 下轮重测 ${spelling.deferred.length} 词`,
                  `${spelling.mastered.length} spelled independently · ${spelling.deferred.length} to retry later`,
                )}
              </Txt>
            )}
          </Panel>
          {!spelling && entries.length > 0 && (
            <View style={{ gap: 2 }}>
              <Txt style={{ fontFamily: fonts.medium, marginBottom: 4 }}>
                {bi("下次复习", "Next review")}
              </Txt>
              {entries.map(([id]) => {
                const word = byId.get(id);
                return (
                  word && (
                    <View
                      key={id}
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        paddingVertical: 7,
                        gap: 10,
                        borderBottomWidth: 1,
                        borderBottomColor: c.border,
                      }}
                    >
                      <Txt
                        style={{
                          flexShrink: 1,
                          fontFamily: fonts.serif,
                          fontSize: 17,
                        }}
                      >
                        {word.word}
                      </Txt>
                      <Txt
                        style={{
                          color: c.textMuted,
                          flexShrink: 1,
                          textAlign: "right",
                        }}
                      >
                        {formatStudyDate(
                          new Date(word.dueAt),
                          locale,
                          "scheduled",
                        )}
                      </Txt>
                    </View>
                  )
                );
              })}
            </View>
          )}
        </View>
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
          {!spelling && mode !== "spelling" && allCount > 0 ? (
            <>
              {missedCount > 0 && (
                <Button
                  onPress={() =>
                    useAppStore.getState().startSpelling(mode, "missed")
                  }
                >
                  {bi(
                    `拼本轮错词 · ${missedCount} 词`,
                    `Spell missed words · ${missedCount}`,
                  )}
                </Button>
              )}
              <Button
                secondary={missedCount > 0}
                onPress={() =>
                  useAppStore.getState().startSpelling(mode, "all")
                }
              >
                {bi(`拼全部 · ${allCount} 词`, `Spell all · ${allCount}`)}
              </Button>
              <Button secondary onPress={() => finish(true)}>
                {bi("稍后", "Later")}
              </Button>
            </>
          ) : (
            <Button onPress={() => finish()}>
              {bi("完成本轮", "Finish round")}
            </Button>
          )}
        </View>
      </View>
    </View>
  );
}
