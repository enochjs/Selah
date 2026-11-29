import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import type { VocabularyWord } from "../../domain/models";
import {
  spellingDifference,
  type SpellingSession,
  type StudyMode,
} from "../../domain/word-study";
import { useAppStore } from "../../state/app-store";
import { useI18n } from "../../shared/i18n";
import { useDialogViewport } from "../../shared/use-dialog-viewport";
import { fonts } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Button, Panel, Txt } from "../../shared/ui";
import { WordPronunciationButton } from "../vocabulary/WordPronunciationButton";
import { StudyHeader } from "./StudyHeader";
import { StudyPassage } from "./StudyPassage";

export function SpellingPractice({
  mode,
  spelling,
  word,
  close,
}: {
  mode: StudyMode;
  spelling: SpellingSession;
  word: VocabularyWord;
  close: () => void;
}) {
  const { bi } = useI18n();
  const { colors: c } = useTheme();
  const webViewport = useDialogViewport(true, true);
  const [draft, setDraft] = useState("");
  const { feedback, queue, mastered, deferred, turn, correcting } = spelling;
  const total = queue.length + mastered.length + deferred.length;
  const independent =
    mastered.length + Number(feedback?.status === "independent");
  const wrong = feedback?.status === "wrong";
  const difference =
    feedback && wrong ? spellingDifference(word.word, feedback.input) : null;
  function continueSpelling() {
    if (!feedback) {
      useAppStore.getState().submitSpelling(mode, turn, draft);
      return;
    }
    setDraft("");
    useAppStore.getState().advanceSpelling(mode, turn);
  }

  return (
    <KeyboardAvoidingView
      style={[{ flex: 1, minHeight: 0 }, webViewport]}
      behavior={Platform.select({ ios: "padding", android: "height" })}
    >
      <StudyHeader
        title={bi("拼写巩固", "Spelling practice")}
        progress={bi(
          `独立拼对 ${independent} / ${total}`,
          `Independent ${independent} / ${total}`,
        )}
        progressRatio={total > 0 ? independent / total : 0}
        close={close}
      />
      <ScrollView
        key={turn}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: 12 }}
      >
        <Panel
          style={{
            width: "100%",
            maxWidth: 620,
            alignSelf: "center",
            padding: 16,
            gap: 12,
          }}
        >
          <Txt style={{ color: c.textMuted, fontSize: 13 }}>
            {correcting
              ? bi("从头拼一遍", "Spell the full word again")
              : bi("根据释义拼写", "Spell the word from its definition")}
          </Txt>
          <Txt style={{ fontFamily: fonts.medium, fontSize: 19 }}>
            {word.meaning}
          </Txt>
          {feedback ? (
            <View style={{ gap: 6 }} accessibilityLiveRegion="polite">
              <Txt
                style={{
                  color: wrong ? c.danger : c.primary,
                  fontFamily: fonts.medium,
                }}
              >
                {wrong
                  ? bi("再核对一下", "Check the spelling")
                  : feedback.status === "corrected"
                    ? bi(
                        "已纠正，稍后独立再拼",
                        "Corrected. Try again independently later.",
                      )
                    : bi("拼对了", "Correct")}
              </Txt>
              {wrong && (
                <Txt style={{ color: c.textMuted }}>
                  {bi("你的答案", "Your answer")} · {feedback.input}
                </Txt>
              )}
              <Txt
                style={{
                  fontFamily: fonts.serif,
                  fontSize: 29,
                  color: c.primaryStrong,
                }}
              >
                {difference ? (
                  <>
                    {difference.before}
                    <Txt
                      style={{
                        fontSize: 29,
                        color: c.danger,
                        textDecorationLine: "underline",
                      }}
                    >
                      {difference.change || "·"}
                    </Txt>
                    {difference.after}
                  </>
                ) : (
                  word.word
                )}
              </Txt>
              {!!difference?.extra && (
                <Txt style={{ color: c.danger, fontSize: 13 }}>
                  {bi("需要更改的输入", "Letters to change")} ·{" "}
                  {difference.extra}
                </Txt>
              )}
            </View>
          ) : (
            <TextInput
              accessibilityLabel={bi("输入英文单词", "Enter the English word")}
              placeholder={bi("输入英文单词", "Enter the English word")}
              placeholderTextColor={c.textMuted}
              value={draft}
              onChangeText={setDraft}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              autoComplete="off"
              keyboardType={Platform.OS === "ios" ? "ascii-capable" : "default"}
              returnKeyType="done"
              onSubmitEditing={continueSpelling}
              submitBehavior="submit"
              maxLength={120}
              style={{
                minHeight: 53,
                borderWidth: 1,
                borderColor: c.border,
                borderRadius: 9,
                backgroundColor: c.background,
                color: c.text,
                fontSize: 20,
                paddingHorizontal: 12,
              }}
            />
          )}
          <WordPronunciationButton
            word={word.word}
            language={word.language}
            compact
            concealWord={!feedback}
          />
          {!!feedback && <StudyPassage word={word} />}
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
          style={{
            width: "100%",
            maxWidth: 620,
            alignSelf: "center",
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <Button
            disabled={!feedback && !draft.trim()}
            onPress={continueSpelling}
            style={{ flexGrow: 1 }}
          >
            {!feedback
              ? bi("核对拼写", "Check spelling")
              : wrong
                ? bi("重新拼写", "Try again")
                : bi("继续", "Continue")}
          </Button>
          <Button
            secondary
            onPress={() => {
              useAppStore.getState().finishStudy(mode, true);
              close();
            }}
          >
            {bi("稍后", "Later")}
          </Button>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
