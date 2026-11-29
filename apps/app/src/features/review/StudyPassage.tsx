import React, { useState } from "react";
import { View } from "react-native";
import type { VocabularyWord } from "../../domain/models";
import { tokenizeWords } from "../../domain/word-tokenization";
import { vocabularyPassage } from "../../data/vocabulary-context";
import { useI18n } from "../../shared/i18n";
import { fonts } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Button, Dialog, Txt } from "../../shared/ui";
import { useSavedWordAudio } from "../vocabulary/useSavedWordAudio";
import { useAudio } from "../audio/AudioProvider";

export function StudyPassage({ word }: { word: VocabularyWord }) {
  const { bi } = useI18n();
  const { colors: c } = useTheme();
  const [open, setOpen] = useState(false);
  const play = useSavedWordAudio();
  const audio = useAudio();
  if (!word.context) return null;
  const passage = vocabularyPassage(word.reference);
  const language = word.language ?? "en";
  const canListen = passage && (language === "en" || language === "zh");
  const playing =
    audio.playing &&
    audio.track?.versePreview &&
    audio.track.bookId === passage?.bookId &&
    audio.track.chapter === passage?.chapter &&
    audio.track.verse === passage?.verse.number &&
    audio.track.locale === language;
  return (
    <View
      style={{
        gap: 8,
        backgroundColor: c.surfaceMuted,
        padding: 14,
        borderRadius: 13,
      }}
    >
      {!!word.reference && (
        <Txt
          style={{ color: c.primary, fontSize: 13, fontFamily: fonts.medium }}
        >
          {word.reference}
        </Txt>
      )}
      <Txt style={{ fontFamily: fonts.serif, fontSize: 16, lineHeight: 25 }}>
        {tokenizeWords(word.context, language).map((token, index) =>
          token.word === word.word ? (
            <Txt
              key={index}
              style={{
                fontFamily: fonts.bold,
                color: c.primaryStrong,
                backgroundColor: c.primarySoft,
                fontSize: 16,
              }}
            >
              {token.text}
            </Txt>
          ) : (
            token.text
          ),
        )}
      </Txt>
      {canListen && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Button small secondary onPress={() => play(word, true)}>
            {playing
              ? bi("暂停原句", "Pause verse")
              : bi("听原句", "Hear verse")}
          </Button>
          <Button small secondary onPress={() => setOpen(true)}>
            {bi("查看上下文", "View passage")}
          </Button>
        </View>
      )}
      {open && passage && (
        <Dialog
          visible
          onClose={() => setOpen(false)}
          title={word.reference}
          heightMode="content"
        >
          <View style={{ gap: 15, paddingBottom: 16 }}>
            {passage.verses
              .filter(
                ({ number }) => Math.abs(number - passage.verse.number) <= 1,
              )
              .map((verse) => (
                <View
                  key={verse.number}
                  style={{
                    gap: 4,
                    padding: 10,
                    borderRadius: 8,
                    backgroundColor:
                      verse.number === passage.verse.number
                        ? c.primarySoft
                        : c.surface,
                  }}
                >
                  <Txt style={{ fontSize: 13, color: c.primary }}>
                    {verse.number}
                  </Txt>
                  <Txt style={{ lineHeight: 23 }}>
                    {language === "zh" ? verse.zh : verse.en}
                  </Txt>
                  <Txt
                    style={{ fontSize: 13, color: c.textMuted, lineHeight: 21 }}
                  >
                    {language === "zh" ? verse.en : verse.zh}
                  </Txt>
                </View>
              ))}
          </View>
        </Dialog>
      )}
    </View>
  );
}
