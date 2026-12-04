import { useEffect, useMemo, useState } from "react";
import { lookupOffline } from "../../data/dictionary";
import { dictionaryLookup } from "../../data/dictionary-runtime";
import type { DictionaryEntry } from "../../domain/dictionary";
import { vocabularyWordId } from "../../domain/vocabulary";
import { useAppStore } from "../../state/app-store";

interface LookupState {
  id: string;
  attempt: number;
  entry: DictionaryEntry | null;
  status: "loading" | "found" | "missing" | "error";
}
export function useWordLookup(word: string, enabled = true, language = "en") {
  const id = vocabularyWordId(word, language);
  const definitionLocale = useAppStore((state) => state.primaryLocale);
  const lookupId = `${definitionLocale}:${id}`;
  const local = useMemo(
    () => (definitionLocale === "zh" ? lookupOffline(word, language) : null),
    [definitionLocale, word, language],
  );
  const [result, setResult] = useState<LookupState | null>(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!word || !enabled) return;
    let active = true;
    if (local) {
      if (language.split("-")[0].toLowerCase() !== "en") return;
      void dictionaryLookup.enrichPronunciations(local, language).then((entry) => {
        if (active && entry !== local) {
          setResult({
            id: lookupId,
            attempt,
            entry,
            status: "found",
          });
        }
      });
      return () => {
        active = false;
      };
    }
    void dictionaryLookup.lookup(word, language, definitionLocale).then(
      (entry) => {
        if (active)
          setResult({
            id: lookupId,
            attempt,
            entry,
            status: entry ? "found" : "missing",
          });
      },
      () => {
        if (active)
          setResult({ id: lookupId, attempt, entry: null, status: "error" });
      },
    );
    return () => {
      active = false;
    };
  }, [
    word,
    language,
    lookupId,
    definitionLocale,
    enabled,
    attempt,
    local,
  ]);
  // Changing words never flashes a previous result, including during review.
  const matched =
    result?.id === lookupId && result.attempt === attempt ? result : null;
  const current: LookupState =
    matched && (!local || matched.entry)
      ? matched
      : local
        ? { id: lookupId, attempt, entry: local, status: "found" }
        : { id: lookupId, attempt, entry: null, status: "loading" };
  const meaning =
    current.entry?.language === definitionLocale
      ? current.entry.meaning
      : undefined;
  useEffect(() => {
    if (!enabled || !meaning) return;
    const store = useAppStore.getState();
    const saved = store.words.find((entry) => entry.id === id);
    if (saved && !saved.meaning.trim()) store.updateMeaning(saved.id, meaning);
  }, [id, enabled, meaning]);
  return { ...current, definitionLocale, retry: () => retry((n) => n + 1) };
}
