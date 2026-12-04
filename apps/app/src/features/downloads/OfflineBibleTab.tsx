import React, { useMemo, useState, type ReactNode } from "react";
import { ActivityIndicator, SectionList, View } from "react-native";
import { BookOpen, Download, Pause, Play } from "lucide-react-native";
import { DownloadProgress } from "../../domain/download-progress";
import type { Book, Locale } from "../../domain/models";
import type {
  ChapterDownload,
  DownloadScope,
  DownloadStatus,
} from "../../domain/offline-audio";
import { isActiveDownload } from "../../domain/offline-audio-selection";
import { useI18n } from "../../shared/i18n";
import { fonts } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Button, Panel, Txt } from "../../shared/ui";
import { bytesLabel } from "./download-format";
import { OfflineBibleBookRow } from "./OfflineBibleBookRow";
import {
  useOfflineAudio,
  useOfflineAudioCatalog,
} from "./OfflineAudioProvider";

type BibleRow =
  | { kind: "book"; key: string; book: Book; entries: ChapterDownload[] }
  | { kind: "chapter"; key: string; entry: ChapterDownload; last: boolean };

interface BibleSection {
  key: Book["testament"];
  data: BibleRow[];
}

interface OfflineBibleTabProps {
  books: Book[];
  locale: Locale;
  chapterRequest: { book: Book; chapter: number } | null;
  notice: ReactNode;
  preparing: boolean;
  choosingBook: boolean;
  busy: boolean;
  onPrepare: (scope: DownloadScope, label: string) => void;
  onChooseBook: () => void;
  onPause: (keys: string[]) => void;
  onResume: (keys: string[]) => void;
  onDelete: (book: Book, chapters: ChapterDownload[]) => void;
}

export function OfflineBibleTab({
  books,
  locale,
  chapterRequest,
  notice,
  preparing,
  choosingBook,
  busy,
  onPrepare,
  onChooseBook,
  onPause,
  onResume,
  onDelete,
}: OfflineBibleTabProps) {
  const { colors: c } = useTheme();
  const { bi } = useI18n();
  const { state } = useOfflineAudioCatalog();
  const [expandedBook, setExpandedBook] = useState<string | null>(null);
  const chapters = useMemo(
    () =>
      Object.values(state.chapters).filter(
        (entry): entry is ChapterDownload =>
          entry.kind !== "hymn" && entry.locale === locale,
      ),
    [state.chapters, locale],
  );
  const { complete, pendingKeys, pausedKeys, waiting, byBook } = useMemo(() => {
    const byBook = new Map<string, ChapterDownload[]>();
    const pendingKeys: string[] = [];
    const pausedKeys: string[] = [];
    let complete = 0;
    let waiting = false;
    for (const chapter of chapters) {
      const entries = byBook.get(chapter.bookId) ?? [];
      entries.push(chapter);
      byBook.set(chapter.bookId, entries);
      if (chapter.status === "complete") complete++;
      if (chapter.status === "waiting") waiting = true;
      if (isActiveDownload(chapter.status)) pendingKeys.push(chapter.key);
      if (chapter.status === "paused" || chapter.status === "failed")
        pausedKeys.push(chapter.key);
    }
    for (const entries of byBook.values())
      entries.sort((a, b) => a.chapter - b.chapter);
    return { complete, pendingKeys, pausedKeys, waiting, byBook };
  }, [chapters]);
  const sections = useMemo(() => {
    const old: BibleSection = { key: "old", data: [] };
    const fresh: BibleSection = { key: "new", data: [] };
    for (const book of books) {
      const entries = byBook.get(book.id);
      if (!entries) continue;
      const { data } = book.testament === "old" ? old : fresh;
      data.push({ kind: "book", key: book.id, book, entries });
      if (book.id === expandedBook)
        entries.forEach((entry, index) => {
          data.push({
            kind: "chapter",
            key: entry.key,
            entry,
            last: index === entries.length - 1,
          });
        });
    }
    return [old, fresh].filter((section) => section.data.length);
  }, [books, byBook, expandedBook]);
  const title = (book: Book) => bi(book.zh, book.en);
  const statusLabel = (status: DownloadStatus) =>
    ({
      queued: bi("排队中", "Queued"),
      downloading: bi("正在下载", "Downloading"),
      paused: bi("已暂停", "Paused"),
      waiting:
        state.network === "offline"
          ? bi("等待联网", "Waiting for connection")
          : state.wifiOnly
            ? bi("等待 Wi-Fi", "Waiting for Wi-Fi")
            : bi("等待网络", "Waiting for network"),
      failed: bi("下载失败", "Failed"),
      complete: bi("已下载", "Downloaded"),
    })[status];
  const errorLabel = (chapter: ChapterDownload) =>
    ({
      network: bi(
        "网络中断，请联网后重试。",
        "Connection interrupted. Reconnect and retry.",
      ),
      storage: bi(
        "存储空间不足，请释放空间后重试。",
        "Free up storage and retry.",
      ),
      integrity: bi(
        "音频未能完整保存，请重试。",
        "The audio could not be saved completely. Retry the download.",
      ),
      unavailable: bi(
        "音频暂不可用，请稍后重试。",
        "Audio is currently unavailable. Try again later.",
      ),
      download: bi(
        "下载未完成，请重试。",
        "The download did not finish. Please retry.",
      ),
    })[chapter.error ?? "download"];

  const header = (
    <View style={{ gap: 16 }}>
      {notice}
      <Panel style={{ padding: 16, gap: 12 }}>
        <BibleDownloadSummary
          locale={locale}
          complete={complete}
          total={chapters.length}
        />
        {waiting && (
          <Txt
            accessibilityLiveRegion="polite"
            style={{ color: c.accentText, lineHeight: 22 }}
          >
            {state.network === "offline"
              ? bi(
                  "目前没有网络，联网后自动继续下载。",
                  "You're offline. Downloads will continue when connected.",
                )
              : state.wifiOnly
                ? bi(
                    "正在等待 Wi-Fi，连接后自动继续下载。",
                    "Waiting for Wi-Fi. Downloads will continue when connected.",
                  )
                : bi(
                    "正在等待可用网络，连接后自动继续下载。",
                    "Waiting for a connection. Downloads will continue when available.",
                  )}
          </Txt>
        )}
        {(pendingKeys.length > 0 || pausedKeys.length > 0) && (
          <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
            {pendingKeys.length > 0 && (
              <Button
                secondary
                small
                icon={Pause}
                disabled={busy}
                onPress={() => onPause(pendingKeys)}
              >
                {bi("全部暂停", "Pause all")}
              </Button>
            )}
            {pausedKeys.length > 0 && (
              <Button
                secondary
                small
                icon={Play}
                disabled={busy}
                onPress={() => onResume(pausedKeys)}
              >
                {bi("继续 / 重试", "Resume / retry")}
              </Button>
            )}
          </View>
        )}
      </Panel>
      <View style={{ gap: 14 }}>
        <Txt style={{ fontFamily: fonts.medium, fontSize: 17 }}>
          {bi("选择下载范围", "Choose what to download")}
        </Txt>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {chapterRequest && (
            <Button
              icon={Download}
              secondary
              disabled={preparing || busy}
              onPress={() =>
                onPrepare(
                  {
                    kind: "chapter",
                    bookId: chapterRequest.book.id,
                    chapter: chapterRequest.chapter,
                  },
                  `${title(chapterRequest.book)} ${chapterRequest.chapter}`,
                )
              }
            >
              {bi("本章", "This chapter")} · {title(chapterRequest.book)}{" "}
              {chapterRequest.chapter}
            </Button>
          )}
          {(
            [
              ["all", bi("整部圣经", "Whole Bible")],
              ["old", bi("旧约", "Old Testament")],
              ["new", bi("新约", "New Testament")],
            ] as const
          ).map(([kind, label]) => (
            <Button
              key={kind}
              icon={Download}
              secondary={kind !== "all"}
              disabled={preparing || busy}
              onPress={() => onPrepare({ kind }, label)}
            >
              {label}
            </Button>
          ))}
          <Button
            secondary
            icon={BookOpen}
            disabled={preparing || busy}
            onPress={onChooseBook}
          >
            {bi("指定书卷", "Choose a book")}
          </Button>
        </View>
        {preparing && !choosingBook && (
          <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
            <ActivityIndicator color={c.primary} />
            <Txt>{bi("正在准备下载清单…", "Preparing your download…")}</Txt>
          </View>
        )}
      </View>
      {chapters.length === 0 && (
        <Panel style={{ padding: 28, alignItems: "center", gap: 12 }}>
          <Download color={c.primary} size={30} strokeWidth={1.5} />
          <Txt>
            {bi(
              "这个语言还没有离线音频。",
              "No offline audio in this language yet.",
            )}
          </Txt>
          <Txt style={{ fontSize: 12, color: c.textMuted }}>
            {bi(
              "选择上方范围，先查看下载大小。",
              "Choose a selection above to check its download size.",
            )}
          </Txt>
        </Panel>
      )}
    </View>
  );
  return (
    <SectionList<BibleRow, BibleSection>
      sections={sections}
      windowSize={7}
      keyExtractor={(row) => row.key}
      stickySectionHeadersEnabled={false}
      style={{ flex: 1, minHeight: 0 }}
      contentContainerStyle={{ paddingBottom: 48 }}
      ListHeaderComponent={header}
      renderSectionHeader={({ section }) => (
        <Txt
          accessibilityRole="header"
          style={{
            fontFamily: fonts.medium,
            fontSize: 18,
            marginTop: 20,
            marginBottom: 10,
          }}
        >
          {section.key === "old"
            ? bi("旧约", "Old Testament")
            : bi("新约", "New Testament")}
        </Txt>
      )}
      renderItem={({ item }) =>
        item.kind === "book" ? (
          <OfflineBibleBookRow
            book={item.book}
            entries={item.entries}
            locale={locale}
            expanded={expandedBook === item.book.id}
            busy={busy}
            statusLabel={statusLabel}
            errorLabel={errorLabel}
            onPause={onPause}
            onResume={onResume}
            onDelete={() => onDelete(item.book, item.entries)}
            onToggleExpanded={() =>
              setExpandedBook(
                expandedBook === item.book.id ? null : item.book.id,
              )
            }
          />
        ) : (
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              gap: 12,
              backgroundColor: c.surface,
              borderColor: c.border,
              borderWidth: 1,
              borderTopWidth: 0,
              borderBottomWidth: item.last ? 1 : 0,
              borderBottomLeftRadius: item.last ? 16 : 0,
              borderBottomRightRadius: item.last ? 16 : 0,
              paddingHorizontal: 16,
              paddingVertical: 6,
              marginBottom: item.last ? 10 : 0,
            }}
          >
            <Txt style={{ fontSize: 13, flexShrink: 1 }}>
              {bi(
                `第 ${item.entry.chapter} 章`,
                `Chapter ${item.entry.chapter}`,
              )}
            </Txt>
            <Txt
              style={{
                fontSize: 13,
                flexShrink: 1,
                textAlign: "right",
                color: item.entry.status === "failed" ? c.danger : c.textMuted,
              }}
            >
              {statusLabel(item.entry.status)}
            </Txt>
          </View>
        )
      }
    />
  );
}

function BibleDownloadSummary({
  locale,
  complete,
  total,
}: {
  locale: Locale;
  complete: number;
  total: number;
}) {
  const { bi } = useI18n();
  const { colors: c } = useTheme();
  const { state } = useOfflineAudio();
  const progress = useMemo(() => new DownloadProgress(), []);
  const { storedBytes, totalBytes, receivedBytes } = progress.select(
    state,
    locale,
  );
  return (
    <View style={{ gap: 8 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <Txt style={{ fontFamily: fonts.medium }}>
          {bi(
            `已下载 ${complete} / ${total} 章`,
            `Downloaded ${complete} / ${total} chapters`,
          )}
        </Txt>
        <Txt style={{ color: c.textMuted, fontSize: 12 }}>
          {bi("音频总占用", "Audio storage")} {bytesLabel(storedBytes)}
        </Txt>
      </View>
      {totalBytes > 0 && (
        <Txt style={{ color: c.textMuted, fontSize: 12 }}>
          {bytesLabel(receivedBytes)} / {bytesLabel(totalBytes)} ·{" "}
          {Math.min(100, Math.floor((receivedBytes / totalBytes) * 100))}%
        </Txt>
      )}
    </View>
  );
}
