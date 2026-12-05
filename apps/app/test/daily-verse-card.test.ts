import React, { type PropsWithChildren } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { themes } from "../src/shared/theme-palettes";

const harness = vi.hoisted(() => ({
  width: 360,
  primaryLocale: "zh" as "zh" | "en",
  locale: "zh" as "zh" | "en",
  bookmarks: [] as string[],
  themeId: "olive" as keyof typeof themes,
  cleanups: [] as (() => void)[],
  playback: {
    loaded: false,
    playing: false,
    repeat: false,
    unavailableReason: undefined as string | undefined,
    toggle: vi.fn(),
    toggleRepeat: vi.fn(),
  },
  buttons: [] as {
    label?: string;
    role?: string;
    state?: Record<string, unknown>;
    onPress?: () => void;
  }[],
}));

vi.mock("react", async (original) => ({
  ...(await original<typeof React>()),
  useEffect: (effect: () => void | (() => void)) => {
    const cleanup = effect();
    if (typeof cleanup === "function") harness.cleanups.push(cleanup);
  },
}));

vi.mock("react-native", () => ({
  View: ({ children }: PropsWithChildren) =>
    React.createElement("div", null, children),
  Image: ({ style }: { style?: Record<string, unknown> }) =>
    React.createElement("img", {
      "data-top": String(style?.top ?? ""),
      "data-height": String(style?.height ?? ""),
    }),
  Pressable: ({
    children,
    accessibilityLabel,
    accessibilityRole,
    accessibilityState,
    onPress,
  }: {
    children?:
      | React.ReactNode
      | ((state: { hovered?: boolean; pressed?: boolean }) => React.ReactNode);
    accessibilityLabel?: string;
    accessibilityRole?: string;
    accessibilityState?: Record<string, unknown>;
    onPress?: () => void;
  }) => {
    harness.buttons.push({
      label: accessibilityLabel,
      role: accessibilityRole,
      state: accessibilityState,
      onPress,
    });
    const rendered =
      typeof children === "function"
        ? children({ hovered: false, pressed: false })
        : children;
    return React.createElement(
      "button",
      {
        "aria-label": accessibilityLabel,
        role: accessibilityRole,
      },
      rendered,
    );
  },
  useWindowDimensions: () => ({ width: harness.width, fontScale: 1 }),
}));

vi.mock("expo-linear-gradient", () => ({
  LinearGradient: ({ colors }: { colors: readonly string[] }) =>
    React.createElement("div", { "data-fade-start": colors[0] }),
}));

vi.mock("expo-router", () => ({ router: { push: vi.fn() } }));

vi.mock("lucide-react-native", () =>
  Object.fromEntries(
    ["Bookmark", "ChevronRight", "Pause", "Play", "Repeat1", "Share2"].map(
      (name) => [
        name,
        ({ size, fill }: { size?: number; fill?: string }) =>
          React.createElement("svg", {
            "data-icon": name,
            "data-size": String(size ?? ""),
            "data-fill": String(fill ?? ""),
          }),
      ],
    ),
  ),
);

vi.mock("../src/shared/theme", () => ({
  typeScale: { caption: 12, label: 13, body: 14 },
  fonts: {
    regular: "DMSans_400Regular",
    medium: "DMSans_500Medium",
    bold: "DMSans_600SemiBold",
    serif: "Lora_400Regular",
    italic: "Lora_400Regular_Italic",
    scriptureZh: "SelahScriptureSC_400Regular",
    scriptureEn: "SourceSerif4_400Regular",
  },
  images: { lake: 1, morning: 2, mountains: 3 },
}));

vi.mock("../src/shared/theme-context", () => ({
  useTheme: () => themes[harness.themeId],
}));

vi.mock("../src/shared/i18n", () => ({
  useI18n: () => ({
    bi: (zh: string, en: string) => (harness.locale === "zh" ? zh : en),
    locale: harness.locale,
  }),
}));

vi.mock("../src/shared/ui", () => {
  const Wrap = ({ children }: PropsWithChildren) =>
    React.createElement("span", null, children);
  return { Eyebrow: Wrap, Txt: Wrap };
});

vi.mock("../src/state/app-store", () => {
  const getState = () => ({
    primaryLocale: harness.primaryLocale,
    bookmarks: harness.bookmarks,
    setChapter: vi.fn(),
    toggleBookmark: vi.fn(),
  });
  return {
    useAppStore: Object.assign(
      (select: (state: ReturnType<typeof getState>) => unknown) =>
        select(getState()),
      { getState },
    ),
  };
});

vi.mock("../src/features/audio/useScripturePlayback", () => ({
  useScripturePlayback: () => ({ passage: harness.playback }),
}));

import {
  DailyVerseCard,
  dailyBannerFadeColors,
  dailyBannerHeight,
  focusCropFrame,
  hexWithAlpha,
} from "../src/features/daily-verse/DailyVerseCard";

const sampleEntry = {
  id: "2026-12-04",
  date: "2026-12-04",
  reference: { bookId: "ezekiel", chapter: 36, verse: 26 },
  imageId: "unused",
  theme: "新生",
  status: "approved" as const,
};

function relativeLuminance(hex: string) {
  const clean = hex.replace("#", "");
  const channels = [0, 2, 4].map((offset) => {
    const s = parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(a: string, b: string) {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

beforeEach(() => {
  harness.width = 360;
  harness.primaryLocale = "zh";
  harness.locale = "zh";
  harness.bookmarks = [];
  harness.themeId = "olive";
  harness.cleanups = [];
  harness.buttons = [];
  harness.playback = {
    loaded: false,
    playing: false,
    repeat: false,
    unavailableReason: undefined,
    toggle: vi.fn(),
    toggleRepeat: vi.fn(),
  };
});

describe("dailyBannerHeight", () => {
  it("tiers phone banner heights by English verse length and clamps safely", () => {
    // 412dp screen → ~372dp card width
    expect(dailyBannerHeight(372, 80, true)).toBe(179);
    expect(dailyBannerHeight(372, 130, true)).toBe(149);
    expect(dailyBannerHeight(372, 220, true)).toBe(119);
    // 360dp screen → ~320dp card width
    expect(dailyBannerHeight(320, 80, true)).toBe(154);
    expect(dailyBannerHeight(320, 130, true)).toBe(128);
    expect(dailyBannerHeight(320, 220, true)).toBe(108);
    // Bounds at extremes
    expect(dailyBannerHeight(200, 50, true)).toBe(140);
    expect(dailyBannerHeight(500, 50, true)).toBe(196);
    expect(dailyBannerHeight(500, 240, true)).toBe(140);
  });

  it("uses wide-screen banner sizing on tablet and desktop", () => {
    expect(dailyBannerHeight(600, 50, false)).toBe(216);
    expect(dailyBannerHeight(600, 260, false)).toBe(216);
    expect(dailyBannerHeight(400, 120, false)).toBe(180);
    expect(dailyBannerHeight(900, 120, false)).toBe(260);
  });
});

describe("focusCropFrame and gradient colors", () => {
  it("crops vertically using focusY without leaving gaps", () => {
    const topCrop = focusCropFrame(320, 128, 1080, 608, 0);
    expect(topCrop.top).toBeCloseTo(0, 5);
    expect(topCrop.height).toBeGreaterThan(128);

    const midCrop = focusCropFrame(320, 128, 1080, 608, 0.5);
    expect(midCrop.top).toBeCloseTo(-(midCrop.height - 128) * 0.5, 5);

    const bottomCrop = focusCropFrame(320, 128, 1080, 608, 1);
    expect(bottomCrop.top + bottomCrop.height).toBeCloseTo(128, 5);
  });

  it("starts the banner fade from the exact dailyPaper color", () => {
    for (const theme of Object.values(themes)) {
      const fade = dailyBannerFadeColors(theme.colors.dailyPaper);
      expect(fade[0]).toBe(theme.colors.dailyPaper);
      expect(fade).toHaveLength(6);
      expect(hexWithAlpha(theme.colors.dailyPaper, 0)).toMatch(/,0\)$/);
    }
  });
});

describe("daily paper theme tokens", () => {
  it("maintains WCAG AA contrast (>= 4.5:1) for ink and muted ink across all 4 themes", () => {
    for (const theme of Object.values(themes)) {
      expect(
        contrastRatio(theme.colors.dailyInk, theme.colors.dailyPaper),
      ).toBeGreaterThanOrEqual(7);
      expect(
        contrastRatio(theme.colors.dailyMutedInk, theme.colors.dailyPaper),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("DailyVerseCard rendering", () => {
  it("renders date as the archive button when onArchive is provided and plain text when omitted", () => {
    const withArchive = renderToStaticMarkup(
      React.createElement(DailyVerseCard, {
        entry: sampleEntry,
        onArchive: vi.fn(),
        onShare: vi.fn(),
      }),
    );
    expect(withArchive).toContain("往日经文，当前");
    expect(withArchive).toContain("data-icon=\"Play\"");
    expect(withArchive).toContain("data-icon=\"Repeat1\"");
    expect(withArchive).toContain("data-icon=\"Share2\"");
    expect(withArchive).toContain("data-icon=\"Bookmark\"");
    expect(withArchive).not.toContain("data-icon=\"History\"");
    const repeatBtn = harness.buttons.find((b) => b.label === "单节循环");
    expect(repeatBtn?.role).toBe("switch");
    expect(repeatBtn?.state?.checked).toBe(false);

    harness.buttons = [];
    const withoutArchive = renderToStaticMarkup(
      React.createElement(DailyVerseCard, {
        entry: sampleEntry,
        onShare: vi.fn(),
      }),
    );
    expect(withoutArchive).not.toContain("往日经文，当前");
  });

  it("uses night dailyPaper as the gradient start color under quiet night theme", () => {
    harness.themeId = "night";
    const html = renderToStaticMarkup(
      React.createElement(DailyVerseCard, {
        entry: sampleEntry,
        onShare: vi.fn(),
      }),
    );
    expect(html).toContain(`data-fade-start="${themes.night.colors.dailyPaper}"`);
  });

  it("reports playback ownership and releases it on unmount (P9)", () => {
    harness.playback.loaded = true;
    const onOwnership = vi.fn();
    renderToStaticMarkup(
      React.createElement(DailyVerseCard, {
        entry: sampleEntry,
        onShare: vi.fn(),
        onPlaybackOwnershipChange: onOwnership,
      }),
    );
    expect(onOwnership).toHaveBeenCalledWith(true);
    for (const cleanup of harness.cleanups) cleanup();
    expect(onOwnership).toHaveBeenLastCalledWith(false);
  });
});
