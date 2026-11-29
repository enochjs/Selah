import { beforeEach, expect, it, vi } from "vitest";

const storage = vi.hoisted(() => {
  const values = new Map<string, string>();
  return {
    values,
    getItem: vi.fn(async (key: string) => values.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => {
      values.set(key, value);
    }),
    removeItem: vi.fn(async (key: string) => {
      values.delete(key);
    }),
  };
});

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: storage,
}));

import { useAppStore } from "../src/state/app-store";

beforeEach(() => {
  storage.values.clear();
  storage.getItem.mockClear();
  storage.setItem.mockClear();
  storage.removeItem.mockClear();
});

it("skips redundant AsyncStorage writes for transient reader flags while persisting real chapter changes", () => {
  useAppStore
    .getState()
    .openReadingPosition({ bookId: "mark", chapter: 8, verse: 1, offset: 0 });
  const writesAfterOpen = storage.setItem.mock.calls.length;
  expect(writesAfterOpen).toBeGreaterThan(0);

  // Transient fields omitted by partialize must not serialize or write again.
  useAppStore.setState({ readingRequest: null });
  useAppStore.getState().setFollowingNarration(true);
  useAppStore.getState().setReaderChromeHidden(true);
  useAppStore.getState().notify("hello");
  expect(storage.setItem).toHaveBeenCalledTimes(writesAfterOpen);

  // A real persisted state change writes immediately.
  useAppStore
    .getState()
    .openReadingPosition({ bookId: "mark", chapter: 9, verse: 1, offset: 0 });
  expect(storage.setItem).toHaveBeenCalledTimes(writesAfterOpen + 1);
});
