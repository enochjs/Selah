import React, { useCallback } from "react";
import { BackHandler } from "react-native";
import { useFocusEffect } from "expo-router";
import { useAppStore } from "../../state/app-store";
import { useNow } from "../../shared/useNow";
import { TodayStudy } from "./TodayStudy";
import { RecallPractice } from "./RecallPractice";
import { SpellingPractice } from "./SpellingPractice";
import { StudyRecap } from "./StudyRecap";

function close() {
  useAppStore.getState().setActiveStudyMode(null);
}

export function ReviewScreen() {
  const now = useNow();
  const mode = useAppStore((state) => state.activeStudyMode);
  const session = useAppStore((state) =>
    mode ? state.studySessions[mode] : null,
  );
  const words = useAppStore((state) => state.words);
  useFocusEffect(
    useCallback(() => {
      if (!mode) return;
      const listener = BackHandler.addEventListener("hardwareBackPress", () => {
        close();
        return true;
      });
      return () => listener.remove();
    }, [mode]),
  );

  if (!mode || !session)
    return (
      <TodayStudy
        now={now}
        start={(mode) => {
          if (useAppStore.getState().startStudy(mode))
            useAppStore.getState().setActiveStudyMode(mode);
        }}
      />
    );
  if (session.spelling) {
    const spelling = session.spelling;
    const word = words.find(({ id }) => id === spelling.queue[0]);
    if (word)
      return (
        <SpellingPractice key={mode} {...{ mode, spelling, word, close }} />
      );
  }
  const step = session.steps[session.cursor];
  const word = words.find(({ id }) => id === step?.wordId);
  if (word && mode !== "spelling")
    return <RecallPractice {...{ mode, session, word, now, close }} />;
  return <StudyRecap {...{ mode, session, words, close }} />;
}
