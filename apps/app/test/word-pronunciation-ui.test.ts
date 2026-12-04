import React, { type PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("react-native", () => ({
  View: ({ children }: PropsWithChildren) =>
    React.createElement("div", null, children),
  Pressable: ({
    children,
    accessibilityLabel,
  }: PropsWithChildren<{ accessibilityLabel?: string }>) =>
    React.createElement(
      "button",
      { "aria-label": accessibilityLabel },
      children,
    ),
}));
vi.mock("lucide-react-native", () => ({
  Volume2: () => React.createElement("i", { "data-icon": "volume" }),
  Square: () => React.createElement("i", { "data-icon": "stop" }),
}));
vi.mock("expo-audio", () => ({
  useAudioPlayer: () => ({ pause: vi.fn(), replace: vi.fn(), play: vi.fn() }),
  useAudioPlayerStatus: () => ({ error: null, didJustFinish: false }),
}));
vi.mock("expo-speech", () => ({
  speak: vi.fn(),
  stop: vi.fn(async () => {}),
  getAvailableVoicesAsync: vi.fn(async () => []),
}));
vi.mock("../src/features/audio/AudioProvider", () => ({
  useAudio: () => ({ playing: false, toggle: vi.fn() }),
}));
vi.mock("../src/shared/i18n", () => ({
  useI18n: () => ({ bi: (zh: string) => zh }),
}));
vi.mock("../src/shared/theme", () => ({
  fonts: { regular: "sans", medium: "sans-medium" },
}));
vi.mock("../src/shared/theme-context", () => ({
  useTheme: () => ({
    colors: {
      primary: "#4C6244",
      primaryStrong: "#33472F",
      primarySoft: "#E7EFE4",
      onPrimary: "#fff",
      border: "#E8E8DF",
      surfaceMuted: "#F1F0EA",
      text: "#222",
      textMuted: "#777",
      danger: "#B9382C",
    },
  }),
}));
vi.mock("../src/shared/ui", () => ({
  Txt: ({ children }: PropsWithChildren) =>
    React.createElement("span", null, children),
  Button: ({ children }: PropsWithChildren) =>
    React.createElement("button", null, children),
}));

import {
  WordPronunciationButton,
  speechLocaleFor,
} from "../src/features/vocabulary/WordPronunciationButton";

it("maps English accents to en-US and en-GB speech locales", () => {
  expect(speechLocaleFor("en", "us")).toBe("en-US");
  expect(speechLocaleFor("en", "uk")).toBe("en-GB");
  expect(speechLocaleFor("en", "other")).toBe("en-US");
  expect(speechLocaleFor("th")).toBe("th");
  expect(speechLocaleFor("zh")).toBe("zh-CN");
});

it("renders paired US/UK pronunciation pills with transparent recording vs device speech status", () => {
  const ttsOnly = renderToStaticMarkup(
    React.createElement(WordPronunciationButton, {
      word: "genealogy",
      language: "en",
      showPhonetics: true,
      entry: {
        word: "genealogy",
        lemma: "genealogy",
        meaning: "家谱",
        phonetic: "/ˌdʒiniˈɑlədʒi/",
        type: "n.",
        source: "ECDICT",
        language: "zh",
        pronunciations: [
          { accent: "us", phonetic: "/ˌdʒiniˈɑlədʒi/" },
          { accent: "uk", phonetic: "/dʒˌiːnɪˈælədʒi/" },
        ],
      },
    }),
  );
  expect(ttsOnly).toContain("美");
  expect(ttsOnly).toContain("/ˌdʒiniˈɑlədʒi/");
  expect(ttsOnly).toContain("英");
  expect(ttsOnly).toContain("/dʒˌiːnɪˈælədʒi/");
  expect(ttsOnly).toContain("系统朗读 · 读法随设备语音");

  const mixed = renderToStaticMarkup(
    React.createElement(WordPronunciationButton, {
      word: "schedule",
      language: "en",
      showPhonetics: true,
      entry: {
        word: "schedule",
        lemma: "schedule",
        meaning: "时间表",
        phonetic: "/ˈskɛ.dʒu.əl/",
        type: "n.",
        source: "ECDICT",
        language: "zh",
        audioUrl:
          "https://api.dictionaryapi.dev/media/pronunciations/en/schedule-us.mp3",
        pronunciations: [
          {
            accent: "us",
            phonetic: "/ˈskɛ.dʒu.əl/",
            audioUrl:
              "https://api.dictionaryapi.dev/media/pronunciations/en/schedule-us.mp3",
          },
          { accent: "uk", phonetic: "/ʃˈɛdʒuːl/, /skˈɛdʒuːl/" },
        ],
      },
    }),
  );
  expect(mixed).toContain("美：词典录音 · 英：系统朗读");

  const recorded = renderToStaticMarkup(
    React.createElement(WordPronunciationButton, {
      word: "water",
      language: "en",
      showPhonetics: true,
      entry: {
        word: "water",
        lemma: "water",
        meaning: "水",
        phonetic: "/ˈwɔtəɹ/",
        type: "n.",
        source: "ECDICT",
        language: "zh",
        audioUrl:
          "https://api.dictionaryapi.dev/media/pronunciations/en/water-us.mp3",
        pronunciations: [
          {
            accent: "us",
            phonetic: "/ˈwɔtəɹ/",
            audioUrl:
              "https://api.dictionaryapi.dev/media/pronunciations/en/water-us.mp3",
          },
          {
            accent: "uk",
            phonetic: "/ˈwɔːtə/",
            audioUrl:
              "https://api.dictionaryapi.dev/media/pronunciations/en/water-uk.mp3",
          },
        ],
      },
    }),
  );
  expect(recorded).toContain("词典录音");
  expect(recorded).not.toContain("系统朗读");
});
