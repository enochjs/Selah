import * as DocumentPicker from "expo-document-picker";
import {
  BackupFileError,
  MAX_BACKUP_BYTES,
  type PickedBackupFile,
} from "../../domain/backup";

export { BackupFileError, type PickedBackupFile };

export async function exportBackupFile(
  filename: string,
  content: string,
  _dialogTitle: string,
): Promise<void> {
  const blob = new Blob([content], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function pickBackupFile(): Promise<PickedBackupFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["application/json", "text/plain"],
    multiple: false,
  });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  const size = asset.file?.size ?? asset.size;
  if (typeof size === "number" && size > MAX_BACKUP_BYTES) {
    throw new BackupFileError("file-too-large", "Backup file exceeds 15 MB");
  }
  try {
    const text = asset.file
      ? await asset.file.text()
      : await (await fetch(asset.uri)).text();
    if (text.length > MAX_BACKUP_BYTES) {
      throw new BackupFileError("file-too-large", "Backup file exceeds 15 MB");
    }
    return { name: asset.name || "selah-backup.json", text };
  } catch (error) {
    if (error instanceof BackupFileError) throw error;
    throw new BackupFileError("read-failed", "Could not read selected file");
  }
}
