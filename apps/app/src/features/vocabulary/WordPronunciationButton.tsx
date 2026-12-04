import { ensureOnlineCompatible } from "../../data/update-compatibility";
import React, { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { Volume2, Square } from "lucide-react-native";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import * as Speech from "expo-speech";
import { thaiPronunciationUri } from "../../data/thai-pronunciation";
import {
  WordPronunciation,
  type PronunciationMode,
} from "../../domain/word-pronunciation";
import {
  getEntryPronunciations,
  type DictionaryEntry,
  type DictionaryPronunciation,
  type PronunciationAccent,
} from "../../domain/dictionary";
import { useAudio } from "../audio/AudioProvider";
import { useI18n } from "../../shared/i18n";
import { fonts } from "../../shared/theme";
import { Button, Txt } from "../../shared/ui";
import { useTheme } from "../../shared/theme-context";

export function speechLocaleFor(
  language: string,
  accent?: PronunciationAccent,
): string {
  if (/^th(?:[-_]|$)/i.test(language)) return "th";
  if (/^en(?:[-_]|$)/i.test(language)) {
    return accent === "uk" ? "en-GB" : "en-US";
  }
  if (/^zh(?:[-_]|$)/i.test(language)) return "zh-CN";
  return language;
}

export function WordPronunciationButton({
  word,
  language = "en",
  entry,
  compact = false,
  concealWord = false,
  showPhonetics = false,
  centered = false,
}: {
  word: string;
  language?: string;
  entry?: DictionaryEntry | null;
  compact?: boolean;
  concealWord?: boolean;
  showPhonetics?: boolean;
  centered?: boolean;
}) {
  return (
    <PronunciationControl
      key={`${language}:${word}`}
      word={word}
      language={language}
      entry={entry}
      compact={compact}
      concealWord={concealWord}
      showPhonetics={showPhonetics}
      centered={centered}
    />
  );
}

function PronunciationControl({
  word,
  language,
  entry,
  compact,
  concealWord,
  showPhonetics,
  centered,
}: {
  word: string;
  language: string;
  entry?: DictionaryEntry | null;
  compact?: boolean;
  concealWord: boolean;
  showPhonetics: boolean;
  centered: boolean;
}) {
  const { colors: c } = useTheme();
  const { bi } = useI18n();
  const audio = useAudio();
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const completion = useRef<((error?: Error) => void) | null>(null);
  const mounted = useRef(true);
  const [mode, setMode] = useState<PronunciationMode>("idle");
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [lastPlayed, setLastPlayed] = useState<{
    accent: PronunciationAccent;
    synthesized: boolean;
  } | null>(null);
  const [error, setError] = useState(false);
  const [synthesized, setSynthesized] = useState<boolean | null>(null);
  const sessionRef = useRef<WordPronunciation | null>(null);

  useEffect(() => {
    mounted.current = true;
    const thai = /^th(?:[-_]|$)/i.test(language);
    const english = /^en(?:[-_]|$)/i.test(language);
    function waitForVoice(start: (finish: (error?: Error) => void) => void) {
      return new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          player.pause();
          void Speech.stop().catch(() => {});
          finish(new Error("Voice unavailable"));
        }, 10000);
        const finish = (error?: Error) => {
          clearTimeout(timeout);
          if (completion.current === finish) completion.current = null;
          if (error) reject(error);
          else resolve();
        };
        completion.current = finish;
        try {
          start(finish);
        } catch {
          finish(new Error("Voice unavailable"));
        }
      });
    }
    let voiceGeneration = 0;
    const session = new WordPronunciation({
      stop: async () => {
        voiceGeneration++;
        completion.current?.(new Error("Stopped"));
        try {
          player.pause();
        } catch {
          /* The hook may already have released the player. */
        }
        await Speech.stop().catch(() => {});
      },
      playAudio: async (url) => {
        const requested = voiceGeneration;
        if (url.startsWith("https://")) await ensureOnlineCompatible();
        if (requested !== voiceGeneration) throw new Error("Stopped");
        return waitForVoice(() => {
          player.replace({ uri: url });
          player.play();
        });
      },
      bundledAudio: thai ? thaiPronunciationUri : undefined,
      speak: async (text, accent) => {
        const requested = voiceGeneration;
        const targetLocale = speechLocaleFor(language, accent);
        let voice: Speech.Voice | undefined;
        if (thai || english) {
          const voices = await Speech.getAvailableVoicesAsync().catch(() => []);
          if (requested !== voiceGeneration) throw new Error("Stopped");
          if (thai) {
            voice = voices.find(({ language: locale }) =>
              /^th(?:[-_]|$)/i.test(locale),
            );
            if (!voice) throw new Error("Thai voice unavailable");
          } else {
            const pattern =
              targetLocale === "en-GB" ? /^en[-_]GB$/i : /^en[-_]US$/i;
            voice = voices.find(({ language: locale }) => pattern.test(locale));
          }
        }
        return waitForVoice((finish) =>
          Speech.speak(text, {
            language: targetLocale,
            voice: voice?.identifier,
            rate: 0.85,
            onDone: () => finish(),
            onStopped: () => finish(),
            onError: () => finish(new Error("Speech unavailable")),
          }),
        );
      },
    });
    sessionRef.current = session;
    return () => {
      mounted.current = false;
      sessionRef.current = null;
      void session.stop().catch(() => {});
    };
  }, [language, player]);

  useEffect(() => {
    if (status.error) completion.current?.(new Error("Audio unavailable"));
    else if (status.didJustFinish) completion.current?.();
  }, [status.error, status.didJustFinish]);

  const items = getEntryPronunciations(entry);
  const primary = items[0];

  function playItem(itemKey: string, item?: DictionaryPronunciation) {
    const session = sessionRef.current;
    if (!session) return;
    if (mode !== "idle" && activeKey === itemKey) {
      void session.stop();
      setMode("idle");
      setActiveKey(null);
      return;
    }
    if (audio.playing) audio.toggle();
    setError(false);
    setActiveKey(itemKey);
    const accent = item?.accent ?? "other";
    void session
      .play(
        word,
        item?.audioUrl,
        (next) => {
          if (!mounted.current) return;
          setMode(next);
          if (next === "idle") {
            setActiveKey((current) => (current === itemKey ? null : current));
          } else {
            const isSynthetic = next === "synthetic";
            setSynthesized(isSynthetic);
            setLastPlayed({ accent, synthesized: isSynthetic });
          }
        },
        accent,
      )
      .catch(() => {
        if (mounted.current) {
          setError(true);
          setActiveKey((current) => (current === itemKey ? null : current));
        }
      });
  }

  function accentLabel(accent: PronunciationAccent) {
    if (accent === "us") return bi("美", "US");
    if (accent === "uk") return bi("英", "UK");
    return "";
  }

  function sourceSummary(): string {
    if (error) {
      return bi(
        "发音暂不可用，请检查设备音量或语音设置后重试。",
        "Voice unavailable. Check volume or speech settings, then retry.",
      );
    }
    if (mode !== "idle" && lastPlayed) {
      const prefix = accentLabel(lastPlayed.accent);
      const kind = lastPlayed.synthesized
        ? bi("系统朗读 · 读法随设备语音", "Device speech · follows system voice")
        : bi("词典录音", "Dictionary recording");
      return prefix ? `${prefix} · ${kind}` : kind;
    }
    if (lastPlayed?.synthesized) {
      const prefix = accentLabel(lastPlayed.accent);
      const kind = bi(
        "系统朗读 · 读法随设备语音",
        "Device speech · follows system voice",
      );
      return prefix ? `${prefix} · ${kind}` : kind;
    }
    const withAudio = items.filter((item) => Boolean(item.audioUrl));
    if (withAudio.length === items.length && items.length > 0) {
      return bi("词典录音", "Dictionary recording");
    }
    if (withAudio.length === 0) {
      return bi(
        "系统朗读 · 读法随设备语音",
        "Device speech · follows system voice",
      );
    }
    return items
      .map((item) => {
        const prefix = accentLabel(item.accent);
        const kind = item.audioUrl
          ? bi("词典录音", "recording")
          : bi("系统朗读", "device speech");
        return prefix ? `${prefix}：${kind}` : kind;
      })
      .join(" · ");
  }

  if (showPhonetics && items.length > 0) {
    return (
      <View
        style={{
          gap: 6,
          alignItems: centered ? "center" : "flex-start",
          width: "100%",
        }}
      >
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: centered ? "center" : "flex-start",
            gap: 8,
          }}
        >
          {items.map((item, index) => {
            const itemKey = `${item.accent}:${index}`;
            const active = mode !== "idle" && activeKey === itemKey;
            const badge = accentLabel(item.accent);
            const Icon = active ? Square : Volume2;
            const actionLabel = active
              ? bi(
                  `停止朗读${badge ? `${badge}音 ` : " "}${word}`,
                  `Stop ${badge ? `${badge} ` : ""}pronunciation for ${word}`,
                )
              : bi(
                  `朗读${badge ? `${badge}音 ` : " "}${word}`,
                  `Pronounce ${word}${badge ? ` (${badge})` : ""}`,
                );
            return (
              <Pressable
                key={itemKey}
                accessibilityRole="button"
                accessibilityLabel={actionLabel}
                accessibilityState={{ selected: active }}
                onPress={() => playItem(itemKey, item)}
                style={({ hovered, pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  minHeight: 44,
                  maxWidth: "100%",
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderRadius: 22,
                  borderWidth: 1,
                  borderColor: active ? c.primary : c.border,
                  backgroundColor: active
                    ? c.primary
                    : hovered
                      ? c.primarySoft
                      : c.surfaceMuted,
                  opacity: pressed ? 0.72 : 1,
                })}
              >
                {!!badge && (
                  <Txt
                    style={{
                      color: active ? c.onPrimary : c.primaryStrong,
                      fontFamily: fonts.medium,
                      fontSize: 12,
                      lineHeight: 17,
                    }}
                  >
                    {badge}
                  </Txt>
                )}
                {!!item.phonetic && (
                  <Txt
                    style={{
                      color: active ? c.onPrimary : c.text,
                      fontSize: 13,
                      lineHeight: 19,
                      flexShrink: 1,
                    }}
                  >
                    {item.phonetic}
                  </Txt>
                )}
                <Icon
                  size={14}
                  color={active ? c.onPrimary : c.primary}
                  strokeWidth={1.8}
                />
              </Pressable>
            );
          })}
        </View>
        <Txt
          accessibilityLiveRegion="polite"
          style={{
            color: error ? c.danger : c.textMuted,
            fontSize: 11,
            lineHeight: 16,
            textAlign: centered ? "center" : "left",
          }}
        >
          {sourceSummary()}
        </Txt>
      </View>
    );
  }

  return (
    <View
      style={
        compact
          ? { alignItems: "center" }
          : { alignItems: centered ? "center" : "flex-start", gap: 6, marginTop: 14 }
      }
    >
      <Button
        small
        secondary
        style={
          compact
            ? {
                width: 44,
                height: 44,
                borderRadius: 22,
                paddingHorizontal: 0,
                paddingVertical: 0,
                gap: 0,
                backgroundColor: c.primarySoft,
              }
            : undefined
        }
        icon={mode === "idle" ? Volume2 : Square}
        label={
          concealWord
            ? mode === "idle"
              ? bi("发音提示", "Pronunciation hint")
              : bi("停止提示", "Stop hint")
            : mode === "idle"
              ? bi(`朗读单词 ${word}`, `Pronounce ${word}`)
              : bi(`停止朗读 ${word}`, `Stop pronouncing ${word}`)
        }
        onPress={() => playItem("primary", primary)}
      >
        {compact
          ? null
          : mode === "idle"
            ? bi("单词发音", "Pronounce")
            : bi("停止朗读", "Stop")}
      </Button>
      {(!compact || error) && (
        <Txt
          accessibilityLiveRegion="polite"
          style={{
            color: error ? c.danger : c.textMuted,
            fontSize: 10,
            maxWidth: compact ? 90 : undefined,
            marginTop: compact ? 4 : 0,
          }}
        >
          {error
            ? compact
              ? bi("发音不可用，重试", "Voice unavailable, retry")
              : bi(
                  "发音暂不可用，请检查设备音量、静音模式与语音设置后重试。",
                  "Voice unavailable. Check volume, silent mode and speech settings, then retry.",
                )
            : (synthesized ?? !primary?.audioUrl)
              ? bi("系统朗读", "Device speech")
              : bi("词典录音", "Dictionary recording")}
        </Txt>
      )}
    </View>
  );
}
