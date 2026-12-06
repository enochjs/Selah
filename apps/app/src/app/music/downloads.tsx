import { useLocalSearchParams } from "expo-router";
import { DownloadedHymnsScreen } from "../../features/audio/DownloadedHymnsScreen";

export default function DownloadedHymnsRoute() {
  const { focusId } = useLocalSearchParams<{ focusId?: string }>();
  return <DownloadedHymnsScreen focusId={focusId} />;
}
