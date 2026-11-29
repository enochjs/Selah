import React, { useMemo, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import {
  ArrowRight,
  ArrowUpDown,
  ArrowUpRight,
  BookMarked,
  BookOpen,
  Eye,
  EyeOff,
  PencilLine,
  Plus,
  Search,
  X,
} from "lucide-react-native";
import { router } from "expo-router";
import { useAppStore } from "../../state/app-store";
import { useI18n } from "../../shared/i18n";
import {
  Button,
  Dialog,
  IconButton,
  Txt,
  inputStyle,
} from "../../shared/ui";
import { fonts, typeScale } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { useNow } from "../../shared/useNow";
import { lookupOffline } from "../../data/dictionary";
import {
  normalizeWord,
  selectVocabularyWords,
  type VocabularyFilter,
  type VocabularySort,
} from "../../domain/vocabulary";
import { getStudyPlan } from "../../domain/word-study";
import type { VocabularyWord } from "../../domain/models";
import { WordDialog, type WordSelection } from "./WordDialog";
import { WordPronunciationButton } from "./WordPronunciationButton";
import { useSavedWordAudio } from "./useSavedWordAudio";
import { formatStudyDate } from "./study-date";

const SORT_ORDER: readonly VocabularySort[] = ["recent", "due", "az"];

export function VocabularyScreen() {
  const { colors: c } = useTheme();
  const { bi, locale } = useI18n();
  const { width } = useWindowDimensions();
  const mobile = width < 760;
  const words = useAppStore((s) => s.words);
  const reviews = useAppStore((s) => s.reviews);
  const playContext = useSavedWordAudio();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<VocabularyFilter>("all");
  const [sort, setSort] = useState<VocabularySort>("recent");
  const [hideMeanings, setHideMeanings] = useState(false);
  const [peekedIds, setPeekedIds] = useState<Record<string, true>>({});
  const [selection, setSelection] = useState<WordSelection | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [newWord, setNewWord] = useState("");
  const [remove, setRemove] = useState<VocabularyWord | null>(null);
  const pendingLookup = useRef<WordSelection | null>(null);
  const [manualLookup, setManualLookup] = useState(false);

  const now = useNow();
  const plan = useMemo(
    () => getStudyPlan(words, reviews, Number.MAX_SAFE_INTEGER, now),
    [words, reviews, now],
  );
  const ready = useMemo(
    () => new Set(plan.review.map(({ id }) => id)),
    [plan.review],
  );
  const notStarted = useMemo(
    () => new Set(plan.newWords.map(({ id }) => id)),
    [plan.newWords],
  );
  const definitions = useMemo(
    () =>
      new Map(
        words.map((word) => [word.id, lookupOffline(word.word, word.language)]),
      ),
    [words],
  );
  const due = ready.size;
  const unstudied = notStarted.size;
  const learned = useMemo(
    () => words.filter((word) => word.repetitions >= 3).length,
    [words],
  );
  const sourceWords =
    filter === "due"
      ? plan.review
      : filter === "new"
        ? plan.newWords
        : words;
  const visibleWords = useMemo(
    () =>
      selectVocabularyWords(
        sourceWords,
        filter === "new" ? "all" : filter,
        query,
        sort,
        now,
      ),
    [sourceWords, filter, query, sort, now],
  );

  const normalizedQuery = normalizeWord(query);
  const hasExactMatch =
    !!normalizedQuery &&
    words.some((word) => normalizeWord(word.word) === normalizedQuery);
  const canQuickLookup = !!normalizedQuery && !hasExactMatch;
  const peekedCount = Object.keys(peekedIds).length;

  function submitWord() {
    const word = normalizeWord(newWord);
    if (!word || !addOpen) return;
    pendingLookup.current = { word, reference: "", context: "" };
    setAddOpen(false);
  }

  function openQuickLookup() {
    if (!canQuickLookup) return;
    setManualLookup(false);
    setSelection({ word: normalizedQuery, reference: "", context: "" });
  }

  function cycleSort() {
    const next =
      SORT_ORDER[(SORT_ORDER.indexOf(sort) + 1) % SORT_ORDER.length];
    setSort(next);
  }

  const sortLabel =
    sort === "recent"
      ? bi("最近", "Recent")
      : sort === "due"
        ? bi("复习", "Due")
        : "A–Z";

  const filters = [
    ["all", bi("全部", "All"), words.length],
    ["due", bi("待回顾", "Due"), due],
    ["new", bi("未学习", "New"), unstudied],
    ["learned", bi("已熟悉", "Familiar"), learned],
  ] as const;

  const gutter = mobile ? 16 : 28;

  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <View
        style={{
          width: "100%",
          maxWidth: 760,
          alignSelf: "center",
          paddingHorizontal: gutter,
          paddingTop: 12,
          paddingBottom: 10,
          gap: 10,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 44,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: c.border,
              backgroundColor: c.surface,
              paddingLeft: 12,
              paddingRight: query ? 4 : 12,
            }}
          >
            <Search size={16} color={c.textMuted} strokeWidth={1.7} />
            <TextInput
              accessibilityLabel={bi("搜索生词", "Search vocabulary")}
              value={query}
              onChangeText={setQuery}
              placeholder={bi(
                "搜索单词、释义或输入新词…",
                "Search or look up a word…",
              )}
              placeholderTextColor={c.textMuted}
              autoCapitalize="none"
              returnKeyType="search"
              onSubmitEditing={openQuickLookup}
              style={{
                flex: 1,
                minWidth: 0,
                fontSize: 14,
                paddingVertical: 10,
                fontFamily: fonts.regular,
                color: c.text,
              }}
            />
            {!!query && (
              <IconButton
                icon={X}
                compact
                size={15}
                targetWidth={36}
                label={bi("清空搜索词", "Clear search input")}
                onPress={() => setQuery("")}
              />
            )}
          </View>
          <IconButton
            icon={hideMeanings ? EyeOff : Eye}
            active={hideMeanings}
            activeStyle="surface"
            size={18}
            label={
              hideMeanings
                ? bi("显示释义", "Show definitions")
                : bi("隐藏释义默背", "Hide definitions")
            }
            onPress={() => {
              setHideMeanings((value) => !value);
              setPeekedIds({});
            }}
            style={
              hideMeanings
                ? { borderRadius: 12 }
                : {
                    backgroundColor: c.surface,
                    borderWidth: 1,
                    borderColor: c.border,
                    borderRadius: 12,
                  }
            }
          />
          <IconButton
            icon={Plus}
            active
            activeStyle="icon"
            size={19}
            label={bi("添加单词", "Add word")}
            onPress={() => setAddOpen(true)}
            style={{
              backgroundColor: c.primarySoft,
              borderRadius: 12,
            }}
          />
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
          }}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flex: 1, minWidth: 0 }}
            contentContainerStyle={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
            }}
          >
            {filters.map(([value, label, count]) => {
              const active = filter === value;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: active }}
                  onPress={() => setFilter(value)}
                  style={({ hovered, pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    minHeight: 44,
                    paddingHorizontal: 10,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: active ? c.primarySoft : c.border,
                    backgroundColor: active
                      ? c.primarySoft
                      : hovered
                        ? c.surfaceMuted
                        : c.surface,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Txt
                    style={{
                      fontSize: typeScale.caption,
                      fontFamily: active ? fonts.bold : fonts.regular,
                      color: active ? c.primaryStrong : c.textMuted,
                    }}
                  >
                    {label}
                  </Txt>
                  <Txt
                    style={{
                      fontSize: 11,
                      color: active ? c.primary : c.textMuted,
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {count}
                  </Txt>
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={bi("切换排序", "Change word sorting")}
            onPress={cycleSort}
            style={({ hovered, pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              minHeight: 44,
              paddingHorizontal: 8,
              borderRadius: 10,
              flexShrink: 0,
              backgroundColor: hovered ? c.surfaceMuted : "transparent",
              opacity: pressed ? 0.65 : 1,
            })}
          >
            <ArrowUpDown size={13} color={c.textMuted} strokeWidth={1.7} />
            <Txt style={{ color: c.textMuted, fontSize: typeScale.caption }}>
              {sortLabel}
            </Txt>
          </Pressable>
        </View>
      </View>

      <FlatList
        data={visibleWords}
        keyExtractor={(word) => word.id}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={{ flex: 1 }}
        contentContainerStyle={{
          width: "100%",
          maxWidth: 760,
          alignSelf: "center",
          paddingHorizontal: gutter,
          paddingTop: 2,
          paddingBottom: 40,
        }}
        ListHeaderComponent={
          canQuickLookup || (hideMeanings && visibleWords.length > 0) ? (
            <View style={{ gap: 10, marginBottom: 10 }}>
              {canQuickLookup && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={bi(
                    `查询并添加 ${normalizedQuery}`,
                    `Look up and add ${normalizedQuery}`,
                  )}
                  onPress={openQuickLookup}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                    minHeight: 48,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: 12,
                    backgroundColor: c.primarySoft,
                    opacity: pressed ? 0.72 : 1,
                  })}
                >
                  <Search size={16} color={c.primary} strokeWidth={1.8} />
                  <Txt
                    style={{
                      flex: 1,
                      color: c.primaryStrong,
                      fontFamily: fonts.medium,
                      fontSize: 14,
                    }}
                  >
                    {bi(
                      `查询并添加「${normalizedQuery}」`,
                      `Look up & add “${normalizedQuery}”`,
                    )}
                  </Txt>
                  <ArrowUpRight size={16} color={c.primary} />
                </Pressable>
              )}
              {hideMeanings && visibleWords.length > 0 && (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 10,
                    backgroundColor: c.surfaceMuted,
                  }}
                >
                  <Txt
                    style={{
                      flex: 1,
                      fontSize: typeScale.caption,
                      color: c.textMuted,
                    }}
                  >
                    {bi(
                      "默背模式：点释义条临时查看，点单词看详情",
                      "Self-test: tap the bar to peek, tap the word for details",
                    )}
                  </Txt>
                  {peekedCount > 0 && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setPeekedIds({})}
                      style={({ pressed }) => ({
                        minHeight: 32,
                        justifyContent: "center",
                        paddingHorizontal: 6,
                        opacity: pressed ? 0.65 : 1,
                      })}
                    >
                      <Txt
                        style={{
                          fontSize: typeScale.caption,
                          fontFamily: fonts.medium,
                          color: c.primary,
                        }}
                      >
                        {bi("全部遮住", "Hide all")}
                      </Txt>
                    </Pressable>
                  )}
                </View>
              )}
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <View style={{ alignItems: "center", paddingVertical: 56, gap: 16 }}>
            <BookMarked size={36} strokeWidth={1.2} color={c.decorative} />
            <Txt
              style={{
                fontFamily: fonts.serif,
                fontSize: 20,
                textAlign: "center",
              }}
            >
              {words.length === 0
                ? bi("还没有收藏单词", "No saved words yet")
                : query.trim()
                  ? bi("没有匹配的单词", "No matching words")
                  : filter === "due"
                    ? bi("今天没有待回顾单词", "No words due today")
                    : filter === "new"
                      ? bi("没有未学习的单词", "No unstudied words")
                      : bi("还没有已熟悉的单词", "No familiar words yet")}
            </Txt>
            <Button
              small
              secondary
              onPress={() => {
                if (!words.length) router.push("/bible");
                else if (query.trim()) setQuery("");
                else {
                  setFilter("all");
                  setQuery("");
                }
              }}
              icon={ArrowRight}
            >
              {!words.length
                ? bi("去读经", "Read the Bible")
                : query.trim()
                  ? bi("清除搜索", "Clear search")
                  : bi("查看全部", "View all")}
            </Button>
          </View>
        }
        renderItem={({ item: word }) => {
          const isDue = ready.has(word.id);
          const isNew = notStarted.has(word.id);
          const definition = definitions.get(word.id) ?? null;
          const meaningText = word.meaning || definition?.meaning || "";
          const veiled = hideMeanings && !peekedIds[word.id];
          return (
            <View
              style={{
                backgroundColor: c.surface,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: c.border,
                padding: 14,
                marginBottom: 10,
                flexDirection: "row",
                alignItems: "flex-start",
                gap: 10,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={word.word}
                  onPress={() => {
                    setManualLookup(false);
                    setSelection({
                      word: word.word,
                      language: word.language,
                      reference: word.reference,
                      context: word.context,
                    });
                  }}
                  style={({ pressed }) => ({
                    opacity: pressed ? 0.68 : 1,
                  })}
                >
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
                        fontSize: 21,
                        lineHeight: 27,
                        color: c.primaryStrong,
                      }}
                    >
                      {word.word}
                    </Txt>
                    {!!definition?.phonetic && (
                      <Txt
                        style={{
                          color: c.textMuted,
                          fontSize: typeScale.caption,
                        }}
                      >
                        {definition.phonetic}
                      </Txt>
                    )}
                    {isNew || isDue ? (
                      <View
                        style={{
                          backgroundColor: isDue
                            ? c.primarySoft
                            : c.surfaceMuted,
                          borderRadius: 6,
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                        }}
                      >
                        <Txt
                          style={{
                            color: isDue ? c.primary : c.textMuted,
                            fontSize: 11,
                            fontFamily: isDue ? fonts.medium : fonts.regular,
                          }}
                        >
                          {isNew ? bi("未学习", "New") : bi("待回顾", "Due")}
                        </Txt>
                      </View>
                    ) : (
                      <Txt
                        style={{
                          color: c.textMuted,
                          fontSize: typeScale.caption,
                        }}
                      >
                        {formatStudyDate(new Date(word.dueAt), locale, "date")}
                      </Txt>
                    )}
                  </View>
                  {!veiled && (
                    <Txt
                      numberOfLines={2}
                      style={{
                        color: meaningText ? c.text : c.textMuted,
                        marginTop: 6,
                        fontSize: 14,
                        lineHeight: 21,
                      }}
                    >
                      {meaningText || bi("轻点查看释义", "Tap to look up")}
                    </Txt>
                  )}
                  {(!!word.reference || (!veiled && !!word.note)) && (
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 10,
                        marginTop: 8,
                      }}
                    >
                      {!!word.reference && (
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          <BookOpen
                            size={12}
                            color={c.primary}
                            strokeWidth={1.7}
                          />
                          <Txt
                            style={{
                              color: c.primary,
                              fontSize: typeScale.caption,
                            }}
                          >
                            {word.reference}
                          </Txt>
                        </View>
                      )}
                      {!veiled && !!word.note && (
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 4,
                            flexShrink: 1,
                          }}
                        >
                          <PencilLine
                            size={12}
                            color={c.textMuted}
                            strokeWidth={1.7}
                          />
                          <Txt
                            numberOfLines={1}
                            style={{
                              color: c.textMuted,
                              fontSize: typeScale.caption,
                              flexShrink: 1,
                            }}
                          >
                            {word.note}
                          </Txt>
                        </View>
                      )}
                    </View>
                  )}
                </Pressable>
                {veiled && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={bi(
                      `查看 ${word.word} 释义`,
                      `Peek meaning for ${word.word}`,
                    )}
                    onPress={() =>
                      setPeekedIds((prev) => ({ ...prev, [word.id]: true }))
                    }
                    style={({ pressed }) => ({
                      marginTop: 8,
                      minHeight: 44,
                      borderRadius: 10,
                      backgroundColor: c.surfaceMuted,
                      paddingHorizontal: 12,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <Eye size={14} color={c.textMuted} strokeWidth={1.7} />
                    <Txt style={{ color: c.textMuted, fontSize: 13 }}>
                      {bi("轻点查看释义", "Tap to peek meaning")}
                    </Txt>
                  </Pressable>
                )}
              </View>
              <WordPronunciationButton
                word={word.word}
                language={word.language}
                entry={definition}
                compact
              />
            </View>
          );
        }}
      />

      <WordDialog
        showMemory
        selection={selection}
        onClose={() => setSelection(null)}
        onSaved={manualLookup ? () => setNewWord("") : undefined}
        onListenContext={playContext}
        onRemove={(word) => {
          setSelection(null);
          setRemove(word);
        }}
        onBack={
          manualLookup
            ? () => {
                setSelection(null);
                setManualLookup(false);
                setAddOpen(true);
              }
            : undefined
        }
      />
      <Dialog
        visible={addOpen}
        onClose={() => setAddOpen(false)}
        title={bi("添加单词", "Add word")}
        presentation={mobile ? "bottom" : "center"}
        heightMode="content"
        keyboardAware
        onDismiss={() => {
          const next = pendingLookup.current;
          pendingLookup.current = null;
          if (next) {
            setManualLookup(true);
            setSelection(next);
          }
        }}
        footer={
          <View style={{ padding: 20 }}>
            <Button
              icon={Search}
              disabled={!normalizeWord(newWord)}
              onPress={submitWord}
            >
              {bi("查看释义", "Look up word")}
            </Button>
          </View>
        }
      >
        <Txt style={{ color: c.textMuted, fontSize: 12, marginBottom: 9 }}>
          {bi("英文单词", "English word")}
        </Txt>
        <TextInput
          accessibilityLabel={bi("新单词", "New word")}
          value={newWord}
          onChangeText={setNewWord}
          autoCapitalize="none"
          returnKeyType="search"
          onSubmitEditing={submitWord}
          placeholder="grace"
          placeholderTextColor={c.textMuted}
          style={inputStyle(c)}
        />
        <Txt
          style={{
            color: c.textMuted,
            fontSize: 12,
            lineHeight: 22,
            marginTop: 16,
          }}
        >
          {bi(
            "输入单词即可自动查词、听发音，再决定是否收藏。",
            "Look up a word, hear its pronunciation, then save it if you like.",
          )}
        </Txt>
      </Dialog>
      <Dialog
        visible={!!remove}
        onClose={() => setRemove(null)}
        title={bi("移除这个单词？", "Remove this word?")}
        presentation={mobile ? "bottom" : "center"}
        heightMode="content"
        footer={
          <View style={{ padding: 20, gap: 10 }}>
            <Button secondary onPress={() => setRemove(null)}>
              {bi("保留单词", "Keep word")}
            </Button>
            <Button
              style={{ backgroundColor: c.danger }}
              onPress={() => {
                if (remove) useAppStore.getState().removeWord(remove.id);
                setRemove(null);
              }}
            >
              {bi("确认移除", "Remove word")}
            </Button>
          </View>
        }
      >
        <Txt style={{ color: c.textMuted, lineHeight: 24 }}>
          {bi(
            `「${remove?.word}」及其释义、原句和笔记将从生词本移除，不再进入回顾。历史回顾记录保留。`,
            `“${remove?.word}”, its definition, sentence and note will be removed from vocabulary and future reviews. Historical review records are kept.`,
          )}
        </Txt>
      </Dialog>
    </View>
  );
}
