import React, { useState } from "react";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import {
  Archive,
  ArrowLeft,
  Check,
  FolderOpen,
  ShieldCheck,
  Upload,
} from "lucide-react-native";
import { useShallow } from "zustand/react/shallow";
import {
  BackupFileError,
  backupFilename,
  createBackupFile,
  parseBackupFile,
  type BackupParseError,
  type BackupRestoreMode,
  type BackupSource,
  type BackupSummary,
  type SelahBackupFile,
} from "../../domain/backup";
import { useI18n } from "../../shared/i18n";
import { fonts, typeScale } from "../../shared/theme";
import { useTheme } from "../../shared/theme-context";
import { Button, Dialog, IconButton, Panel, Txt } from "../../shared/ui";
import { flushAppStorage, useAppStore } from "../../state/app-store";
import { exportBackupFile, pickBackupFile } from "./backup-file";

interface PendingRestore {
  filename: string;
  backup: SelahBackupFile;
  summary: BackupSummary;
}

function formatBackupDate(iso: string, locale: "zh" | "en"): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return iso;
  return date.toLocaleDateString(locale === "zh" ? "zh-CN" : "en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function describeParseError(
  error: BackupParseError,
  bi: (zh: string, en: string) => string,
): string {
  switch (error) {
    case "invalid-json":
      return bi(
        "所选文件不是有效的备份文件，请确认选择了 Selah 导出的 .json 文件。",
        "This file is not a valid JSON backup exported from Selah.",
      );
    case "unsupported-format":
      return bi(
        "这不是 Selah 的备份文件，未能识别内容格式。",
        "This file is not recognized as a Selah backup.",
      );
    case "unsupported-version":
      return bi(
        "这份备份由更新版本的息语导出，请先更新应用后再恢复。",
        "This backup was created by a newer version of Selah. Update the app to restore it.",
      );
    case "invalid-data":
      return bi(
        "备份文件内容不完整，为保护当前数据未执行恢复。",
        "The backup file is incomplete. Nothing was changed.",
      );
  }
}

function describeFileError(
  error: unknown,
  bi: (zh: string, en: string) => string,
  action: "export" | "import",
): string {
  if (error instanceof BackupFileError) {
    if (error.code === "sharing-unavailable") {
      return bi(
        "当前设备暂不支持文件导出分享。",
        "File sharing is unavailable on this device.",
      );
    }
    if (error.code === "file-too-large") {
      return bi(
        "文件体积过大，请选择 Selah 导出的备份文件。",
        "This file is too large. Please choose a Selah backup file.",
      );
    }
  }
  return action === "export"
    ? bi("暂时无法导出备份，请稍后再试。", "Could not export backup. Please try again.")
    : bi("暂时无法读取所选文件，请稍后再试。", "Could not read the selected file.");
}

function StatTile({
  label,
  value,
  unit,
  wide,
}: {
  label: string;
  value: number;
  unit: string;
  wide: boolean;
}) {
  const { colors: c } = useTheme();
  return (
    <View
      style={{
        flexGrow: 1,
        flexBasis: wide ? "44%" : "100%",
        backgroundColor: c.surface,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: c.border,
        gap: 4,
      }}
    >
      <Txt style={{ color: c.textMuted, fontSize: typeScale.caption }}>
        {label}
      </Txt>
      <Txt style={{ fontFamily: fonts.serif, fontSize: 24, color: c.text }}>
        {value}
        <Txt style={{ fontSize: typeScale.label, color: c.textMuted }}>
          {` ${unit}`}
        </Txt>
      </Txt>
    </View>
  );
}

function RestoreModeOption({
  selected,
  title,
  description,
  onPress,
}: {
  selected: boolean;
  title: string;
  description: string;
  onPress: () => void;
}) {
  const { colors: c } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, selected }}
      aria-checked={selected}
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 12,
        padding: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: selected ? c.primary : c.border,
        backgroundColor: selected ? c.primarySoft : c.surface,
        opacity: pressed ? 0.72 : 1,
      })}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          marginTop: 1,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 1.5,
          borderColor: selected ? c.primary : c.textMuted,
          backgroundColor: selected ? c.primary : "transparent",
        }}
      >
        {selected && <Check size={13} color={c.onPrimary} strokeWidth={2.4} />}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Txt style={{ fontFamily: fonts.medium, fontSize: 14 }}>{title}</Txt>
        <Txt
          style={{
            color: c.textMuted,
            fontSize: typeScale.caption,
            lineHeight: 19,
          }}
        >
          {description}
        </Txt>
      </View>
    </Pressable>
  );
}

export function BackupScreen() {
  const { colors: c } = useTheme();
  const { bi, locale } = useI18n();
  const { width, fontScale = 1 } = useWindowDimensions();
  const mobile = width < 760;
  const twoColumnStats = width >= 340 && fontScale < 1.35;

  const stats = useAppStore(
    useShallow((s) => ({
      wordCount: s.words.length,
      bookmarkCount: s.bookmarks.length,
      favoriteHymnCount: s.favoriteHymns.length,
      playlistCount: s.musicPlaylists.length,
      lastBackupAt: s.lastBackupAt,
      notify: s.notify,
    })),
  );

  const [busy, setBusy] = useState<"export" | "import" | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingRestore | null>(null);
  const [mode, setMode] = useState<BackupRestoreMode>("merge");

  async function handleExport() {
    if (busy) return;
    setBusy("export");
    setErrorMessage(null);
    try {
      const now = new Date();
      const snapshot = createBackupFile(
        useAppStore.getState() as BackupSource,
        now,
      );
      const filename = backupFilename(now);
      const json = JSON.stringify(snapshot, null, 2);
      await exportBackupFile(
        filename,
        json,
        bi("Selah 息语 · 个人记录备份", "Selah · Personal records backup"),
      );
      useAppStore.getState().recordBackupExport(now.toISOString());
      await flushAppStorage();
      stats.notify(bi("备份文件已导出", "Backup exported"));
    } catch (error) {
      setErrorMessage(describeFileError(error, bi, "export"));
    } finally {
      setBusy(null);
    }
  }

  async function handlePickImport() {
    if (busy) return;
    setBusy("import");
    setErrorMessage(null);
    try {
      const picked = await pickBackupFile();
      if (!picked) return;
      const parsed = parseBackupFile(picked.text);
      if (!parsed.ok) {
        setErrorMessage(describeParseError(parsed.error, bi));
        return;
      }
      setMode("merge");
      setPending({
        filename: picked.name,
        backup: parsed.backup,
        summary: parsed.summary,
      });
    } catch (error) {
      setErrorMessage(describeFileError(error, bi, "import"));
    } finally {
      setBusy(null);
    }
  }

  async function confirmRestore() {
    if (!pending) return;
    const chosenMode = mode;
    useAppStore.getState().restoreBackup(pending.backup.data, chosenMode);
    await flushAppStorage();
    setPending(null);
    setErrorMessage(null);
    stats.notify(
      chosenMode === "merge"
        ? bi("已合并备份记录", "Backup merged into your library")
        : bi("已从备份恢复记录", "Records restored from backup"),
    );
  }

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{
        padding: mobile ? 20 : 35,
        paddingBottom: 40,
      }}
    >
      <View
        style={{ maxWidth: 640, width: "100%", alignSelf: "center", gap: 22 }}
      >
        <View style={{ gap: 10 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              marginLeft: -10,
            }}
          >
            <IconButton
              icon={ArrowLeft}
              label={bi("返回", "Back")}
              onPress={() => {
                if (router.canGoBack()) router.back();
                else router.replace("/me");
              }}
            />
            <Archive size={22} color={c.primary} strokeWidth={1.6} />
            <Txt style={{ fontFamily: fonts.medium, fontSize: 26 }}>
              {bi("备份与恢复", "Backup & restore")}
            </Txt>
          </View>
          <Txt style={{ color: c.textMuted, lineHeight: 22 }}>
            {bi(
              "无需账号，随时把你的生词、经文收藏、阅读进度和歌单安全带走。",
              "No account required. Export or restore your words, bookmarks, reading progress and playlists anytime.",
            )}
          </Txt>
        </View>

        <Panel
          style={{
            backgroundColor: c.primarySoft,
            padding: 18,
            gap: 14,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <Txt style={{ fontFamily: fonts.medium, fontSize: 15 }}>
              {bi("当前设备记录", "On this device")}
            </Txt>
            <Txt style={{ color: c.textMuted, fontSize: typeScale.caption }}>
              {stats.lastBackupAt
                ? bi(
                    `上次备份：${formatBackupDate(stats.lastBackupAt, locale)}`,
                    `Last backup: ${formatBackupDate(stats.lastBackupAt, locale)}`,
                  )
                : bi("尚未备份", "Not backed up yet")}
            </Txt>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <StatTile
              label={bi("生词本", "Saved words")}
              value={stats.wordCount}
              unit={bi("词", "words")}
              wide={twoColumnStats}
            />
            <StatTile
              label={bi("经文收藏", "Saved verses")}
              value={stats.bookmarkCount}
              unit={bi("处", "verses")}
              wide={twoColumnStats}
            />
            <StatTile
              label={bi("喜爱诗歌", "Favorite hymns")}
              value={stats.favoriteHymnCount}
              unit={bi("首", "songs")}
              wide={twoColumnStats}
            />
            <StatTile
              label={bi("个人歌单", "Personal playlists")}
              value={stats.playlistCount}
              unit={bi("个", "lists")}
              wide={twoColumnStats}
            />
          </View>
          <Txt
            style={{
              color: c.textMuted,
              fontSize: typeScale.caption,
              lineHeight: 19,
            }}
          >
            {bi(
              "备份仅包含个人记录与阅读偏好，不含离线下载的音频，文件很小，便于长期留存。",
              "Backups include personal records and preferences only, excluding downloaded audio so files stay lightweight.",
            )}
          </Txt>
        </Panel>

        <Panel style={{ paddingHorizontal: 18 }}>
          <View style={{ paddingVertical: 18, gap: 12 }}>
            <View style={{ gap: 4 }}>
              <Txt style={{ fontFamily: fonts.medium, fontSize: 16 }}>
                {bi("导出备份", "Export backup")}
              </Txt>
              <Txt
                style={{
                  color: c.textMuted,
                  fontSize: typeScale.label,
                  lineHeight: 20,
                }}
              >
                {bi(
                  "生成一份备份文件，可发给自己、存到网盘或本地文件夹。换手机时随时导入恢复。",
                  "Create a single backup file to save in cloud storage or send to yourself for a new device.",
                )}
              </Txt>
            </View>
            <Button
              icon={Upload}
              disabled={busy !== null}
              onPress={() => {
                void handleExport();
              }}
            >
              {busy === "export"
                ? bi("正在准备备份…", "Preparing backup…")
                : bi("导出我的记录", "Export my records")}
            </Button>
          </View>

          <View
            style={{
              borderTopWidth: 1,
              borderColor: c.border,
              paddingVertical: 18,
              gap: 12,
            }}
          >
            <View style={{ gap: 4 }}>
              <Txt style={{ fontFamily: fonts.medium, fontSize: 16 }}>
                {bi("从备份恢复", "Restore from backup")}
              </Txt>
              <Txt
                style={{
                  color: c.textMuted,
                  fontSize: typeScale.label,
                  lineHeight: 20,
                }}
              >
                {bi(
                  "选择此前导出的 Selah 备份文件。恢复前会先展示内容预览，可选择合并或替换。",
                  "Choose a Selah backup file. You can preview its contents and choose to merge or replace before applying.",
                )}
              </Txt>
            </View>
            <Button
              secondary
              icon={FolderOpen}
              disabled={busy !== null}
              onPress={() => {
                void handlePickImport();
              }}
            >
              {busy === "import"
                ? bi("正在读取文件…", "Reading file…")
                : bi("选择备份文件", "Choose backup file")}
            </Button>
            {errorMessage && (
              <Txt
                accessibilityLiveRegion="polite"
                style={{
                  color: c.danger,
                  fontSize: typeScale.label,
                  lineHeight: 20,
                }}
              >
                {errorMessage}
              </Txt>
            )}
          </View>
        </Panel>

        <View style={{ flexDirection: "row", gap: 9, paddingHorizontal: 4 }}>
          <ShieldCheck
            size={16}
            color={c.textMuted}
            strokeWidth={1.5}
            style={{ marginTop: 2 }}
          />
          <Txt
            style={{
              flex: 1,
              color: c.textMuted,
              fontSize: typeScale.caption,
              lineHeight: 19,
            }}
          >
            {bi(
              "备份文件完全由你自行保管，息语不会将你的阅读记录、生词或歌单上传到服务器。",
              "You stay in full control of your backup files. Selah never uploads your personal records to any server.",
            )}
          </Txt>
        </View>
      </View>

      <Dialog
        visible={pending !== null}
        onClose={() => setPending(null)}
        title={bi("确认恢复备份", "Review backup")}
        presentation={mobile ? "bottom" : "center"}
        footer={
          <View
            style={{
              flexDirection: "row",
              justifyContent: "flex-end",
              gap: 10,
              borderTopWidth: 1,
              borderTopColor: c.border,
              paddingHorizontal: 20,
              paddingVertical: 14,
            }}
          >
            <Button secondary small onPress={() => setPending(null)}>
              {bi("取消", "Cancel")}
            </Button>
            <Button
              small
              onPress={() => {
                void confirmRestore();
              }}
            >
              {mode === "merge"
                ? bi("确认合并", "Merge records")
                : bi("确认替换", "Replace records")}
            </Button>
          </View>
        }
      >
        {pending && (
          <View style={{ gap: 16 }}>
            <View
              style={{
                backgroundColor: c.surfaceMuted,
                borderRadius: 12,
                padding: 14,
                gap: 6,
              }}
            >
              <Txt style={{ fontFamily: fonts.medium, fontSize: 14 }}>
                {pending.filename}
              </Txt>
              <Txt style={{ color: c.textMuted, fontSize: typeScale.caption }}>
                {bi(
                  `导出日期：${formatBackupDate(pending.summary.exportedAt, locale)}`,
                  `Exported on ${formatBackupDate(pending.summary.exportedAt, locale)}`,
                )}
              </Txt>
              <Txt
                style={{
                  color: c.text,
                  fontSize: typeScale.label,
                  lineHeight: 21,
                  marginTop: 4,
                }}
              >
                {bi(
                  `包含 ${pending.summary.wordCount} 个生词（${pending.summary.reviewCount} 条复习记录）、${pending.summary.bookmarkCount} 处经文收藏、${pending.summary.favoriteHymnCount} 首喜爱诗歌、${pending.summary.playlistCount} 个个人歌单。`,
                  `Contains ${pending.summary.wordCount} words (${pending.summary.reviewCount} reviews), ${pending.summary.bookmarkCount} saved verses, ${pending.summary.favoriteHymnCount} favorite hymns, and ${pending.summary.playlistCount} personal playlists.`,
                )}
              </Txt>
            </View>

            <View style={{ gap: 10 }}>
              <Txt style={{ fontFamily: fonts.medium, fontSize: 14 }}>
                {bi("恢复方式", "Restore mode")}
              </Txt>
              <RestoreModeOption
                selected={mode === "merge"}
                title={bi("合并到现有记录（推荐）", "Merge with current records (Recommended)")}
                description={bi(
                  "保留当前设备上的生词、收藏和歌单，补充备份里的记录并保留更完整的复习进度；外观设置保持不变。",
                  "Keep your current words, bookmarks and playlists, add missing items from the backup, and keep current appearance settings.",
                )}
                onPress={() => setMode("merge")}
              />
              <RestoreModeOption
                selected={mode === "replace"}
                title={bi("替换现有记录", "Replace current records")}
                description={bi(
                  "用这份备份完整替换当前设备的阅读位置、词汇、收藏、歌单和外观偏好（不会删除已下载的离线音频）。",
                  "Replace current reading position, vocabulary, bookmarks, playlists and preferences with this backup. Offline audio stays intact.",
                )}
                onPress={() => setMode("replace")}
              />
            </View>
          </View>
        )}
      </Dialog>
    </ScrollView>
  );
}
