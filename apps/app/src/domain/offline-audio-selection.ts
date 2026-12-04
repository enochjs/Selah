import type { Locale } from "./models";
import type {
  DownloadStatus,
  HymnDownload,
  OfflineState,
} from "./offline-audio";

export const offlineAudioTabs = ["hymns", "zh", "en"] as const;
export type OfflineAudioTab = (typeof offlineAudioTabs)[number];

export type DownloadParams = {
  bookId?: string | string[];
  chapter?: string | string[];
  locale?: string | string[];
};

export function initialOfflineAudioTab(
  params: DownloadParams,
  saved: string | null,
  primaryLocale: Locale,
): OfflineAudioTab {
  if (params.locale === "zh" || params.locale === "en") return params.locale;
  if (params.bookId !== undefined || params.chapter !== undefined)
    return primaryLocale;
  return offlineAudioTabs.find((tab) => tab === saved) ?? primaryLocale;
}

export function filterDownloadedHymns(
  entries: HymnDownload[],
  search: string,
): HymnDownload[] {
  const query = search.trim().toLowerCase();
  if (!query) return entries;
  return entries.filter(({ hymn }) =>
    [hymn.titleZh, hymn.titleEn].some((title) =>
      title.toLowerCase().includes(query),
    ),
  );
}

export function isActiveDownload(status: DownloadStatus): boolean {
  return (
    status === "queued" || status === "downloading" || status === "waiting"
  );
}

export function summarizeOfflineProgress({
  chapters,
  assets,
  transfers,
}: Pick<OfflineState, "chapters" | "assets" | "transfers">) {
  const counts = {
    hymns: { complete: 0, active: 0, progress: 0 },
    zh: { complete: 0, active: 0, progress: 0 },
    en: { complete: 0, active: 0, progress: 0 },
  };
  for (const entry of Object.values(chapters)) {
    const tab = entry.kind === "hymn" ? "hymns" : entry.locale;
    const count = counts[tab];
    if (entry.status === "complete") {
      count.complete++;
    } else if (isActiveDownload(entry.status)) {
      count.active++;
      let totalBytes = 0;
      let receivedBytes = 0;
      for (const file of entry.files) {
        totalBytes += file.size;
        receivedBytes +=
          assets[file.path]?.sha256 === file.sha256
            ? file.size
            : Math.max(0, Math.min(file.size, transfers[file.path] ?? 0));
      }
      if (totalBytes > 0) count.progress += receivedBytes / totalBytes;
    }
  }
  let total = 0;
  let progress = 0;
  const categories = offlineAudioTabs.flatMap((tab) => {
    const count = counts[tab];
    if (!count.active) return [];
    const categoryTotal = count.complete + count.active;
    total += categoryTotal;
    progress += count.complete + count.progress;
    return [{ tab, complete: count.complete, total: categoryTotal }];
  });
  return { categories, value: total ? progress / total : 0 };
}
