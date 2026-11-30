import React, { useEffect, useRef, useState } from "react";
import { View, TextInput, Pressable, useWindowDimensions } from "react-native";
import {
  Plus,
  Check,
  X,
  PencilLine,
  ChevronDown,
  ChevronUp,
  Play,
  Pause,
  Trash2,
} from "lucide-react-native";
import type { VocabularyWord } from "../../domain/models";
import {
  vocabularyPassage,
  vocabularyTranslation,
} from "../../data/vocabulary-context";
import { useAudio } from "../audio/AudioProvider";
import { useSavedWordAudio } from "./useSavedWordAudio";
import { useWordLookup } from "./useWordLookup";
import { WordDefinition } from "./WordDefinition";
import { WordSources } from "./WordSources";
import { WordPronunciationButton } from "./WordPronunciationButton";
import { WordMemoryPanel } from "./WordMemoryPanel";
import { normalizeWord, vocabularyWordId } from "../../domain/vocabulary";
import { useAppStore } from "../../state/app-store";
import { useI18n } from "../../shared/i18n";
import { Txt, Dialog, Button, IconButton, inputStyle } from "../../shared/ui";
import { fonts } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";

export interface WordSelection {
  word: string;
  language?: string;
  reference: string;
  context: string;
}
export function WordDialog({
  selection,
  onClose,
  onBack,
  onSaved,
  onRemove,
  showMemory = false,
}: {
  selection: WordSelection | null;
  onClose: () => void;
  onBack?: () => void;
  onSaved?: () => void;
  onRemove?: (word: VocabularyWord) => void;
  showMemory?: boolean;
}) {
  return selection ? (
    <WordDialogContent
      key={[
        vocabularyWordId(normalizeWord(selection.word), selection.language),
        selection.reference,
        selection.context,
      ].join(":")}
      selection={selection}
      onClose={onClose}
      onBack={onBack}
      onSaved={onSaved}
      onRemove={onRemove}
      showMemory={showMemory}
    />
  ) : null;
}
function WordDialogContent({
  selection,
  onClose,
  onBack,
  onSaved,
  onRemove,
  showMemory,
}: {
  selection: WordSelection;
  onClose: () => void;
  onBack?: () => void;
  onSaved?: () => void;
  onRemove?: (word: VocabularyWord) => void;
  showMemory: boolean;
}) {
  const { colors: c } = useTheme();
  const { bi } = useI18n();
  const audio = useAudio();
  const playContext = useSavedWordAudio();
  const { width } = useWindowDimensions();
  const mobile = width < 760;
  const [visible, setVisible] = useState(true);
  const [confirmClose, setConfirmClose] = useState(false);
  const exitToInput = useRef(false);
  const removeRequested = useRef<VocabularyWord | null>(null);
  const normalized = normalizeWord(selection.word);
  const language = selection.language ?? "en";
  const id = vocabularyWordId(normalized, language);
  const lookup = useWordLookup(normalized, true, language);
  const { entry } = lookup;
  const passage = selection.context
    ? vocabularyPassage(selection.reference)
    : null;
  const canListenContext =
    !!passage && (language === "en" || language === "zh");
  const contextPlaying =
    canListenContext &&
    audio.playing &&
    !!audio.track?.versePreview &&
    audio.track.bookId === passage.bookId &&
    audio.track.chapter === passage.chapter &&
    audio.track.verse === passage.verse.number &&
    audio.track.locale === language;
  const previewStopped = useRef(false);
  const previewState = useRef({
    playing: contextPlaying,
    toggle: audio.toggle,
  });
  useEffect(() => {
    if (contextPlaying) previewStopped.current = false;
    previewState.current = { playing: contextPlaying, toggle: audio.toggle };
  }, [contextPlaying, audio.toggle]);
  useEffect(
    () => () => {
      if (previewState.current.playing && !previewStopped.current) {
        previewStopped.current = true;
        previewState.current.toggle();
      }
    },
    [],
  );
  function closeDialog() {
    if (contextPlaying && !previewStopped.current) {
      previewStopped.current = true;
      audio.toggle();
    }
    setVisible(false);
  }
  function requestClose(back = false) {
    exitToInput.current = back;
    if (noteChanged) setConfirmClose(true);
    else closeDialog();
  }
  const translation = vocabularyTranslation(
    selection.reference,
    selection.context,
    language,
  );
  const existing = useAppStore((state) =>
    state.words.find((word) => word.id === id),
  );
  const [note, setNote] = useState(existing?.note ?? "");
  const [noteOpen, setNoteOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const noteChanged = note.trim() !== (existing?.note ?? "").trim();
  const longContext =
    selection.context.length > 90 || (translation?.length ?? 0) > 40;
  const Chevron = contextOpen ? ChevronUp : ChevronDown;
  const ContextPlayIcon = contextPlaying ? Pause : Play;
  const addWord = useAppStore((state) => state.addWord);
  const updateWordDetails = useAppStore((state) => state.updateWordDetails);
  const notify = useAppStore((state) => state.notify);
  function save() {
    const meaning =
      existing?.meaning?.trim() ||
      (entry?.language === lookup.definitionLocale ? entry.meaning : "");
    if (existing) {
      updateWordDetails(existing.id, meaning, note);
      if (noteChanged) notify(bi("笔记已保存", "Note saved"));
    } else {
      const added = addWord(
        normalized,
        meaning,
        selection.reference,
        selection.context,
        note,
        language,
      );
      if (added) onSaved?.();
      notify(
        bi(
          "已加入生词本，并安排首次回顾",
          "Added to your vocabulary and review schedule",
        ),
      );
    }
    closeDialog();
  }
  return (
    <Dialog
      visible={visible}
      onClose={() => requestClose()}
      onDismiss={() => {
        const target = removeRequested.current;
        removeRequested.current = null;
        if (target && onRemove) onRemove(target);
        else if (exitToInput.current && onBack) onBack();
        else onClose();
      }}
      title={normalized}
      width={480}
      presentation={mobile ? "bottom" : "center"}
      keyboardAware
      heightMode="content"
      bodyStyle={{
        paddingHorizontal: 20,
        paddingTop: 4,
        paddingBottom: noteOpen ? 20 : 0,
      }}
      header={({ onClose: closeHeader, dismissible }) => (
        <View
          style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Txt
              accessibilityRole="header"
              style={{
                flex: 1,
                fontFamily: fonts.serif,
                fontSize: 32,
                color: c.primaryStrong,
              }}
            >
              {normalized}
            </Txt>
            <IconButton
              icon={X}
              onPress={closeHeader}
              disabled={!dismissible}
              label={bi("关闭查词", "Close lookup")}
              size={19}
              style={{ width: 44, height: 44, marginRight: -10 }}
            />
          </View>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 8,
              marginTop: 4,
            }}
          >
            {!!entry && (entry.phonetic || entry.lemma !== normalized) && (
              <Txt
                style={{
                  color: c.textMuted,
                  fontSize: 13,
                  lineHeight: 21,
                  flexShrink: 1,
                }}
              >
                {[
                  entry.phonetic,
                  entry.lemma !== normalized
                    ? bi("原形 ", "Base form ") + entry.lemma
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Txt>
            )}
            <WordPronunciationButton
              word={normalized}
              language={language}
              entry={entry}
              compact
            />
          </View>
        </View>
      )}
      footer={
        <View
          style={{
            borderTopWidth: 1,
            borderColor: c.border,
            paddingHorizontal: 20,
            paddingTop: 12,
            paddingBottom: 12,
            gap: 8,
          }}
        >
          {confirmClose ? (
            <>
              <Txt style={{ fontSize: 13, lineHeight: 20, color: c.text }}>
                {bi("笔记有未保存的修改。", "Your note has unsaved changes.")}
              </Txt>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Button
                  small
                  secondary
                  style={{ flex: 1 }}
                  onPress={() => {
                    exitToInput.current = false;
                    setConfirmClose(false);
                  }}
                >
                  {bi("继续编辑", "Keep editing")}
                </Button>
                <Button
                  small
                  secondary
                  style={{ flex: 1 }}
                  onPress={closeDialog}
                >
                  {bi("放弃修改", "Discard changes")}
                </Button>
              </View>
              <Button icon={existing ? Check : Plus} onPress={save}>
                {existing
                  ? bi("保存并关闭", "Save and close")
                  : bi("加入生词本并关闭", "Add to vocabulary and close")}
              </Button>
            </>
          ) : (
            <>
              <Button icon={existing ? Check : Plus} onPress={save}>
                {existing
                  ? noteChanged
                    ? bi("保存笔记", "Save note")
                    : bi("完成", "Done")
                  : bi("加入生词本", "Add to vocabulary")}
              </Button>
              {onBack && (
                <Button secondary onPress={() => requestClose(true)}>
                  {bi("返回输入", "Back to input")}
                </Button>
              )}
            </>
          )}
        </View>
      }
    >
      <WordDefinition
        {...lookup}
        savedMeaning={existing?.meaning}
        showDetails={false}
      />
      {!!selection.context && (
        <View
          style={{
            borderLeftWidth: 2,
            borderColor: c.border,
            paddingLeft: 13,
            marginTop: 22,
            gap: 8,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <Txt
              style={{
                color: c.primary,
                fontFamily: fonts.medium,
                fontSize: 13,
                flexShrink: 1,
              }}
            >
              {selection.reference}
            </Txt>
            {canListenContext && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  contextPlaying
                    ? bi(
                        `暂停 ${normalized} 所在经句`,
                        `Pause the passage for ${normalized}`,
                      )
                    : bi(
                        `聆听 ${normalized} 所在经句`,
                        `Listen to the passage for ${normalized}`,
                      )
                }
                accessibilityState={{ selected: contextPlaying }}
                onPress={() => {
                  previewStopped.current = false;
                  playContext(selection, true);
                }}
                style={({ pressed }) => ({
                  minHeight: 44,
                  minWidth: 44,
                  marginVertical: -6,
                  justifyContent: "center",
                  alignItems: "flex-end",
                  opacity: pressed ? 0.65 : 1,
                })}
              >
                <View
                  pointerEvents="none"
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 5,
                    minHeight: 32,
                    paddingHorizontal: 11,
                    paddingVertical: 5,
                    borderRadius: 16,
                    backgroundColor: contextPlaying ? c.primary : c.primarySoft,
                  }}
                >
                  <ContextPlayIcon
                    size={13}
                    color={contextPlaying ? c.onPrimary : c.primaryStrong}
                    strokeWidth={1.8}
                  />
                  <Txt
                    style={{
                      color: contextPlaying ? c.onPrimary : c.primaryStrong,
                      fontSize: 12,
                      lineHeight: 17,
                      fontFamily: fonts.medium,
                    }}
                  >
                    {contextPlaying
                      ? bi("暂停原句", "Pause verse")
                      : bi("播放原句", "Play verse")}
                  </Txt>
                </View>
              </Pressable>
            )}
          </View>
          <Txt
            numberOfLines={!longContext || contextOpen ? undefined : 2}
            style={{
              fontFamily: fonts.serif,
              fontSize: 14,
              lineHeight: 23,
              color: c.textMuted,
            }}
          >
            {selection.context}
          </Txt>
          {!!translation && (
            <Txt
              numberOfLines={!longContext || contextOpen ? undefined : 2}
              style={{ fontSize: 13, lineHeight: 22, color: c.textMuted }}
            >
              {translation}
            </Txt>
          )}
          {longContext && (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: contextOpen }}
              onPress={() => setContextOpen((value) => !value)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                alignSelf: "flex-start",
                gap: 4,
                minHeight: 44,
              }}
            >
              <Txt style={{ fontSize: 13, color: c.primary }}>
                {contextOpen
                  ? bi("收起原句", "Show less")
                  : bi("展开原句", "Full passage")}
              </Txt>
              <Chevron size={13} color={c.primary} />
            </Pressable>
          )}
        </View>
      )}
      {showMemory && existing && <WordMemoryPanel word={existing} />}
      <View style={{ marginTop: 14 }}>
        {!noteOpen && !!note && (
          <Txt
            numberOfLines={2}
            style={{ fontSize: 13, lineHeight: 22, color: c.textMuted }}
          >
            {note}
          </Txt>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: noteOpen }}
          onPress={() => setNoteOpen((value) => !value)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            minHeight: 44,
          }}
        >
          <PencilLine size={14} color={c.textMuted} />
          <Txt style={{ fontSize: 13, color: c.textMuted }}>
            {noteOpen
              ? bi("收起笔记", "Hide note")
              : existing?.note
                ? bi("编辑笔记", "Edit note")
                : bi("添加笔记", "Add note")}
          </Txt>
        </Pressable>
      </View>
      {noteOpen && (
        <TextInput
          accessibilityLabel={bi(
            "个人笔记（选填）",
            "Personal note (optional)",
          )}
          value={note}
          onChangeText={setNote}
          autoFocus
          multiline
          placeholder={bi(
            "记下联想或学习心得，也可以留空…",
            "An association or thought, if you like…",
          )}
          placeholderTextColor={c.textMuted}
          style={[
            inputStyle(c),
            {
              minHeight: 80,
              marginTop: 6,
              textAlignVertical: "top",
              fontSize: 13,
              lineHeight: 22,
            },
          ]}
        />
      )}
      <View style={{ marginTop: 12 }}>
        <WordSources entry={entry} />
      </View>
      {existing && onRemove && (
        <View
          style={{
            marginTop: 16,
            paddingTop: 12,
            borderTopWidth: 1,
            borderColor: c.border,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={bi(
              `移除 ${existing.word}`,
              `Remove ${existing.word}`,
            )}
            onPress={() => {
              removeRequested.current = existing;
              closeDialog();
            }}
            style={({ hovered, pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 7,
              minHeight: 44,
              borderRadius: 10,
              backgroundColor: hovered ? c.dangerSoft : "transparent",
              opacity: pressed ? 0.65 : 1,
            })}
          >
            <Trash2 size={15} color={c.danger} strokeWidth={1.7} />
            <Txt
              style={{
                color: c.danger,
                fontSize: 13,
                fontFamily: fonts.medium,
              }}
            >
              {bi("从生词本移除", "Remove from vocabulary")}
            </Txt>
          </Pressable>
        </View>
      )}
    </Dialog>
  );
}
