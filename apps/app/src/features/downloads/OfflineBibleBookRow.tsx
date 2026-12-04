import React from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { BookOpen, Pause, Play, RefreshCw, Trash2 } from "lucide-react-native";
import type { Book, Locale } from "../../domain/models";
import type {
  ChapterDownload,
  DownloadStatus,
} from "../../domain/offline-audio";
import { isActiveDownload } from "../../domain/offline-audio-selection";
import { useI18n } from "../../shared/i18n";
import { fonts } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Button, IconButton, Panel, Txt } from "../../shared/ui";
import { useAppStore } from "../../state/app-store";
import { DownloadProgressTrack } from "./OfflineDownloadProgressBar";

export function OfflineBibleBookRow({
  book,
  entries,
  locale,
  expanded,
  busy,
  statusLabel,
  errorLabel,
  onPause,
  onResume,
  onDelete,
  onToggleExpanded,
}: {
  book: Book;
  entries: ChapterDownload[];
  locale: Locale;
  expanded: boolean;
  busy: boolean;
  statusLabel: (status: DownloadStatus) => string;
  errorLabel: (entry: ChapterDownload) => string;
  onPause: (keys: string[]) => void;
  onResume: (keys: string[]) => void;
  onDelete: () => void;
  onToggleExpanded: () => void;
}) {
  const { bi } = useI18n();
  const { colors: c } = useTheme();
  const title = bi(book.zh, book.en);
  const saved = entries.filter((entry) => entry.status === "complete");
  const pending = entries.filter((entry) => isActiveDownload(entry.status));
  const resumable = entries.filter(
    (entry) => entry.status === "paused" || entry.status === "failed",
  );
  const failed = entries.find((entry) => entry.status === "failed");
  const active = entries.find((entry) => entry.status === "downloading");
  return (
    <Panel
      style={{
        padding: 16,
        gap: 12,
        marginBottom: expanded ? 0 : 10,
        borderBottomWidth: expanded ? 0 : 1,
        borderBottomLeftRadius: expanded ? 0 : 16,
        borderBottomRightRadius: expanded ? 0 : 16,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, gap: 5 }}>
          <Txt style={{ fontFamily: fonts.medium, fontSize: 17 }}>{title}</Txt>
          <Txt style={{ color: c.textMuted, fontSize: 12 }}>
            {bi(
              `已下载 ${saved.length} / ${book.chapters.length} 章`,
              `Downloaded ${saved.length} / ${book.chapters.length} chapters`,
            )}
          </Txt>
        </View>
        <IconButton
          icon={Trash2}
          disabled={busy}
          onPress={onDelete}
          label={bi(
            `删除${title}的${locale === "en" ? "英文" : "中文"}音频`,
            `Delete ${title} audio in ${locale === "en" ? "English" : "Chinese"}`,
          )}
        />
      </View>
      <DownloadProgressTrack
        value={saved.length / book.chapters.length}
        label={bi(`${title}章节进度`, `${title} chapter progress`)}
      />
      <Txt style={{ fontSize: 12, color: failed ? c.danger : c.textMuted }}>
        {active
          ? bi(
              `正在下载第 ${active.chapter} 章`,
              `Downloading chapter ${active.chapter}`,
            )
          : [
              ...new Set(entries.map((entry) => statusLabel(entry.status))),
            ].join(" · ")}
      </Txt>
      {failed && (
        <Txt style={{ fontSize: 12, color: c.danger, lineHeight: 20 }}>
          {errorLabel(failed)}
        </Txt>
      )}
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        {!!pending.length && (
          <Button
            secondary
            small
            icon={Pause}
            disabled={busy}
            onPress={() => onPause(pending.map((entry) => entry.key))}
          >
            {bi("暂停", "Pause")}
          </Button>
        )}
        {!!resumable.length && (
          <Button
            secondary
            small
            icon={failed ? RefreshCw : Play}
            disabled={busy}
            onPress={() => onResume(resumable.map((entry) => entry.key))}
          >
            {failed ? bi("重试", "Retry") : bi("继续下载", "Resume")}
          </Button>
        )}
        {!!saved.length && (
          <Button
            secondary
            small
            icon={BookOpen}
            onPress={() => {
              useAppStore.getState().setPrimaryLocale(locale);
              useAppStore.getState().setChapter(book.id, saved[0].chapter);
              router.push("/bible");
            }}
          >
            {bi("前往阅读", "Read")}
          </Button>
        )}
        <Button secondary small onPress={onToggleExpanded}>
          {expanded
            ? bi("收起章节", "Hide chapters")
            : bi("查看章节", "View chapters")}
        </Button>
      </View>
    </Panel>
  );
}
