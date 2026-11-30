import type { VocabularyWord } from "../../domain/models";
import { matchesSavedContext } from "../../domain/vocabulary";
import { vocabularyPassage } from "../../data/vocabulary-context";
import { getChapterRecording } from "../../data/audio-repository";
import { isVerseMissing } from "../../domain/scripture-audio";
import { useAppStore } from "../../state/app-store";
import { useI18n } from "../../shared/i18n";
import { useAudio } from "../audio/AudioProvider";
import { chapterTracks } from "../audio/catalog";

export type WordContextAudio = Pick<
  VocabularyWord,
  "reference" | "context" | "language"
>;

export function useSavedWordAudio() {
  const { bi } = useI18n();
  const { playQueue, track: current, toggle } = useAudio();
  return (word: WordContextAudio, preview = false) => {
    const notify = useAppStore.getState().notify;
    const passage = vocabularyPassage(word.reference);
    const locale = word.language ?? "en";
    if (passage && (locale === "en" || locale === "zh")) {
      const { bookId, chapter, verse } = passage;
      if (!matchesSavedContext(word.context, verse[locale])) {
        notify(
          bi(
            "当前录音与收藏的原句不同。",
            "The current recording differs from your saved sentence.",
          ),
        );
        return;
      }
      if (
        isVerseMissing(
          getChapterRecording(bookId, chapter, locale),
          verse.number,
        )
      ) {
        notify(
          bi(
            "原录音未朗读本节",
            "This verse is not narrated in the source recording.",
          ),
        );
        return;
      }
      const tracks = chapterTracks(bookId, chapter, locale);
      const index = tracks.findIndex((track) =>
        preview
          ? track.verse === verse.number &&
            (track.coveredVerses?.length ?? 0) <= 1 &&
            track.startTime !== undefined &&
            track.endTime !== undefined
          : track.verse === verse.number ||
            track.coveredVerses?.includes(verse.number),
      );
      if (index >= 0) {
        if (preview) {
          const target = tracks[index];
          const id = `${target.id}:preview`;
          if (current?.id === id) toggle();
          else playQueue([{ ...target, id, versePreview: true }]);
        } else playQueue(tracks, index, "verse");
        return;
      }
    }
    notify(
      bi(
        "这条原句暂时无法单独播放。",
        "Verse audio is unavailable for this sentence.",
      ),
    );
  };
}
