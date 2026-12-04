import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import {
  BackupFileError,
  MAX_BACKUP_BYTES,
  type PickedBackupFile,
} from "../../domain/backup";

export { BackupFileError, type PickedBackupFile };

export async function exportBackupFile(
  filename: string,
  content: string,
  dialogTitle: string,
): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new BackupFileError(
      "sharing-unavailable",
      "Sharing is unavailable on this device",
    );
  }
  const file = new File(Paths.cache, filename);
  await file.write(content);
  try {
    await Sharing.shareAsync(file.uri, {
      mimeType: "application/json",
      UTI: "public.json",
      dialogTitle,
    });
  } finally {
    try {
      if (file.exists) file.delete();
    } catch {
      /* Ignore cache cleanup failures after sharing completes. */
    }
  }
}

export async function pickBackupFile(): Promise<PickedBackupFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["application/json", "text/plain", "*/*"],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  if (typeof asset.size === "number" && asset.size > MAX_BACKUP_BYTES) {
    throw new BackupFileError("file-too-large", "Backup file exceeds 15 MB");
  }
  try {
    const text = await new File(asset.uri).text();
    if (text.length > MAX_BACKUP_BYTES) {
      throw new BackupFileError("file-too-large", "Backup file exceeds 15 MB");
    }
    return { name: asset.name || "selah-backup.json", text };
  } catch (error) {
    if (error instanceof BackupFileError) throw error;
    throw new BackupFileError("read-failed", "Could not read selected file");
  }
}
