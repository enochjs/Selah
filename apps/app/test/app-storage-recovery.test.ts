import { expect, it, vi } from "vitest";

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn(),
    setItem: vi.fn(),
    removeItem: vi.fn(),
    getAllKeys: vi.fn(),
  },
}));

import {
  createAppStorage,
  type AppStorageRecovery,
} from "../src/state/app-storage";
const createDeduplicatedAppStorage = (
  storage: Parameters<typeof createAppStorage>[0],
  recovery: AppStorageRecovery,
) => createAppStorage<never>(storage, { recovery });

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: vi.fn(async (key: string) => values.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => {
      values.set(key, value);
    }),
    removeItem: vi.fn(async (key: string) => {
      values.delete(key);
    }),
    getAllKeys: vi.fn(async () => [...values.keys()]),
  };
}

const fresh = (): AppStorageRecovery => ({
  backupKey: null,
  readFailed: false,
});
const value = (words: string[]) => ({ state: { words }, version: 1 }) as never;

it("keeps a backup of unparsable data and starts from defaults", async () => {
  const storage = memoryStorage({ lib: "{broken" });
  const recovery = fresh();
  const adapter = createDeduplicatedAppStorage(storage, recovery);

  expect(await adapter.getItem("lib")).toBeNull();
  expect(recovery.backupKey).toMatch(/^lib\.corrupt-\d+$/);
  expect(storage.values.get(recovery.backupKey!)).toBe("{broken");
  expect(recovery.readFailed).toBe(false);

  await adapter.setItem("lib", value(["a"]));
  expect(storage.values.get("lib")).toContain('"words":["a"]');
});

it("retains only the most recent corrupt backups", async () => {
  const storage = memoryStorage({
    lib: "{broken",
    "lib.corrupt-1": "x",
    "lib.corrupt-2": "x",
    "lib.corrupt-3": "x",
  });
  const adapter = createDeduplicatedAppStorage(storage, fresh());
  await adapter.getItem("lib");
  const backups = [...storage.values.keys()].filter((key) =>
    key.startsWith("lib.corrupt-"),
  );
  expect(backups).toHaveLength(3);
  expect(backups).not.toContain("lib.corrupt-1");
});

it("never overwrites stored data after a failed read", async () => {
  const storage = memoryStorage({ lib: "{}" });
  storage.getItem.mockRejectedValueOnce(new Error("disk"));
  const recovery = fresh();
  const adapter = createDeduplicatedAppStorage(storage, recovery);

  await expect(adapter.getItem("lib")).rejects.toThrow("disk");
  expect(recovery.readFailed).toBe(true);
  await adapter.setItem("lib", value(["defaults"]));
  expect(storage.setItem).not.toHaveBeenCalled();
  expect(storage.values.get("lib")).toBe("{}");
});

it("blocks writes when the corrupt payload cannot be backed up", async () => {
  const storage = memoryStorage({ lib: "{broken" });
  storage.setItem.mockRejectedValueOnce(new Error("full"));
  const recovery = fresh();
  const adapter = createDeduplicatedAppStorage(storage, recovery);

  expect(await adapter.getItem("lib")).toBeNull();
  expect(recovery.readFailed).toBe(true);
  await adapter.setItem("lib", value(["defaults"]));
  expect(storage.values.get("lib")).toBe("{broken");
});

it("round-trips a valid payload and skips identical writes", async () => {
  const storage = memoryStorage();
  const adapter = createDeduplicatedAppStorage(storage, fresh());
  const words = ["a"];
  await adapter.setItem("lib", value(words));
  await adapter.setItem("lib", value(words));
  expect(storage.setItem).toHaveBeenCalledTimes(1);
  expect(await adapter.getItem("lib")).toEqual({
    state: { words: ["a"] },
    version: 1,
  });
});

function deferred() {
  const storage = memoryStorage();
  const adapter = createAppStorage<{
    words: string[];
    readingPosition: number;
  }>(storage, {
    recovery: fresh(),
    deferrableKeys: ["readingPosition"],
    deferMs: 1000,
    maxDeferMs: 3000,
  });
  const shared = ["a"];
  const state = (readingPosition: number, words = shared) => ({
    state: { words, readingPosition },
    version: 1,
  });
  return { storage, adapter, state };
}

it("coalesces frequent deferrable changes into one trailing write", async () => {
  vi.useFakeTimers();
  try {
    const { storage, adapter, state } = deferred();
    const words = ["a"];
    await adapter.setItem("lib", state(0, words));
    expect(storage.setItem).toHaveBeenCalledTimes(1);

    await adapter.setItem("lib", state(1, words));
    await vi.advanceTimersByTimeAsync(500);
    await adapter.setItem("lib", state(2, words));
    await vi.advanceTimersByTimeAsync(999);
    expect(storage.setItem).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(storage.setItem).toHaveBeenCalledTimes(2);
    expect(storage.values.get("lib")).toContain('"readingPosition":2');
  } finally {
    vi.useRealTimers();
  }
});

it("still writes a continuously changing value within the maximum delay", async () => {
  vi.useFakeTimers();
  try {
    const { storage, adapter, state } = deferred();
    const words = ["a"];
    await adapter.setItem("lib", state(0, words));
    for (let position = 1; position <= 8; position += 1) {
      await adapter.setItem("lib", state(position, words));
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(storage.setItem.mock.calls.length).toBeGreaterThanOrEqual(2);
  } finally {
    vi.useRealTimers();
  }
});

it("writes immediately for other changes and carries deferred keys along", async () => {
  vi.useFakeTimers();
  try {
    const { storage, adapter, state } = deferred();
    await adapter.setItem("lib", state(0));
    await adapter.setItem("lib", state(5));
    expect(storage.setItem).toHaveBeenCalledTimes(1);

    await adapter.setItem("lib", state(5, ["a", "b"]));
    expect(storage.setItem).toHaveBeenCalledTimes(2);
    expect(storage.values.get("lib")).toContain('"readingPosition":5');
    await vi.advanceTimersByTimeAsync(5000);
    expect(storage.setItem).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});

it("flush writes the pending value immediately", async () => {
  vi.useFakeTimers();
  try {
    const { storage, adapter, state } = deferred();
    await adapter.setItem("lib", state(0));
    await adapter.setItem("lib", state(7));
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    await adapter.flush();
    expect(storage.values.get("lib")).toContain('"readingPosition":7');
    await adapter.flush();
    expect(storage.setItem).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});
