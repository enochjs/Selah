import AsyncStorage from "@react-native-async-storage/async-storage";
import type { PersistStorage, StorageValue } from "zustand/middleware";

const CORRUPT_BACKUP_LIMIT = 3;
/** Quiet period before a deferred write is flushed. */
const DEFER_MS = 1500;
/** A continuously changing deferred value is still written at least this often. */
const MAX_DEFER_MS = 5000;

export interface AppStorageRecovery {
  /** Raw payload that could not be parsed was preserved under this key. */
  backupKey: string | null;
  /** Reading failed, so writes stay disabled to protect the stored data. */
  readFailed: boolean;
}

export const appStorageRecovery: AppStorageRecovery = {
  backupKey: null,
  readFailed: false,
};

type KeyValueStorage = Pick<
  typeof AsyncStorage,
  "getItem" | "setItem" | "removeItem" | "getAllKeys"
>;

export interface AppStorage<T> extends PersistStorage<T> {
  /** Writes any deferred state immediately, e.g. when the app is backgrounded. */
  flush: () => Promise<void>;
}

export interface AppStorageOptions {
  recovery?: AppStorageRecovery;
  /**
   * State keys that change very often and may be written lazily. Any change to
   * another key still writes immediately and carries the deferred keys along.
   */
  deferrableKeys?: readonly string[];
  deferMs?: number;
  maxDeferMs?: number;
}

async function backupCorruptPayload(
  storage: KeyValueStorage,
  name: string,
  raw: string,
): Promise<string | null> {
  const backupKey = `${name}.corrupt-${Date.now()}`;
  try {
    await storage.setItem(backupKey, raw);
    const stale = (await storage.getAllKeys())
      .filter((key) => key.startsWith(`${name}.corrupt-`))
      .sort()
      .slice(0, -CORRUPT_BACKUP_LIMIT);
    await Promise.all(stale.map((key) => storage.removeItem(key)));
    return backupKey;
  } catch {
    return null;
  }
}

function changedKeys(
  left: Record<string, unknown>,
  right: Record<string, unknown>,
): string[] {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].filter((key) => !Object.is(left[key], right[key]));
}

export function createAppStorage<T extends object>(
  storage: KeyValueStorage = AsyncStorage,
  {
    recovery = appStorageRecovery,
    deferrableKeys = [],
    deferMs = DEFER_MS,
    maxDeferMs = MAX_DEFER_MS,
  }: AppStorageOptions = {},
): AppStorage<T> {
  const deferrable = new Set(deferrableKeys);
  let persisted: StorageValue<T> | null = null;
  let pending: {
    name: string;
    value: StorageValue<T>;
    since: number;
    timer: ReturnType<typeof setTimeout>;
  } | null = null;

  const write = (name: string, value: StorageValue<T>) => {
    persisted = value;
    return storage.setItem(name, JSON.stringify(value));
  };
  const clearPending = () => {
    if (pending) clearTimeout(pending.timer);
    pending = null;
  };
  const flush = async () => {
    const next = pending;
    clearPending();
    if (next && !recovery.readFailed) await write(next.name, next.value);
  };
  const defer = (name: string, value: StorageValue<T>) => {
    const now = Date.now();
    const since = pending?.since ?? now;
    clearPending();
    const delay = Math.max(0, Math.min(deferMs, since + maxDeferMs - now));
    pending = {
      name,
      value,
      since,
      timer: setTimeout(() => {
        flush().catch((error) => {
          console.warn("Could not save app data", error);
        });
      }, delay),
    };
  };

  return {
    flush,
    getItem: async (name) => {
      persisted = null;
      clearPending();
      let raw: string | null;
      try {
        raw = await storage.getItem(name);
      } catch (error) {
        // A failed read must never be followed by a write of default data.
        recovery.readFailed = true;
        throw error;
      }
      if (raw === null) return null;
      try {
        persisted = JSON.parse(raw) as StorageValue<T>;
        return persisted;
      } catch {
        // Keep the unreadable payload so it can be recovered manually.
        recovery.backupKey = await backupCorruptPayload(storage, name, raw);
        if (!recovery.backupKey) recovery.readFailed = true;
        return null;
      }
    },
    setItem: (name, value) => {
      if (recovery.readFailed) return;
      if (!persisted || persisted.version !== value.version)
        return (clearPending(), write(name, value));
      const changed = changedKeys(
        persisted.state as Record<string, unknown>,
        value.state as Record<string, unknown>,
      );
      if (changed.length === 0) {
        clearPending();
        return;
      }
      if (changed.every((key) => deferrable.has(key))) {
        defer(name, value);
        return;
      }
      clearPending();
      return write(name, value);
    },
    removeItem: (name) => {
      persisted = null;
      clearPending();
      return storage.removeItem(name);
    },
  };
}
