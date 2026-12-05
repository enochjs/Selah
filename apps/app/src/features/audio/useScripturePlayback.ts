import { useCallback, useMemo } from "react";
import { useI18n } from "../../shared/i18n";
import { useAppStore } from "../../state/app-store";
import { useAudio } from "./AudioProvider";
import {
  matchesScripturePassage,
  resolveScripturePlayback,
  scripturePlaybackMessage,
  type ScriptureReference,
} from "./scripture-playback";

export function useScripturePlayback(reference?: ScriptureReference | null) {
  const { track, playing, playQueue, toggle, passageRepeat, setPassageRepeat } =
    useAudio();
  const { bi, locale } = useI18n();
  const primaryLocale = useAppStore((state) => state.primaryLocale) ?? locale;
  const notify = useAppStore((state) => state.notify);
  const playVerse = useCallback(
    (target: ScriptureReference, onPlay: () => void): boolean => {
      const playback = resolveScripturePlayback(
        target,
        primaryLocale,
        "chapter",
      );
      if ("unavailable" in playback) {
        notify(scripturePlaybackMessage(playback.unavailable, bi));
        return false;
      }
      onPlay();
      playQueue(playback.tracks, playback.index);
      return true;
    },
    [bi, notify, playQueue, primaryLocale],
  );
  const selection = useMemo(
    () =>
      reference &&
      resolveScripturePlayback(reference, primaryLocale, "passage"),
    [reference, primaryLocale],
  );
  const loaded =
    !!reference && matchesScripturePassage(track, reference, primaryLocale);
  return {
    playVerse,
    passage: selection
      ? {
          loaded,
          playing: loaded && playing,
          repeat: passageRepeat === "verse",
          unavailableReason:
            "unavailable" in selection
              ? scripturePlaybackMessage(selection.unavailable, bi)
              : null,
          toggle: () => {
            if (loaded) {
              toggle();
              return;
            }
            if ("unavailable" in selection) return;
            useAppStore.getState().setFollowingNarration(false);
            playQueue(selection.tracks, selection.index);
          },
          toggleRepeat: () => {
            if ("unavailable" in selection) return;
            setPassageRepeat(passageRepeat === "verse" ? "off" : "verse");
          },
        }
      : null,
  };
}
