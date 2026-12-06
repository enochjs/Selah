import { useWindowDimensions } from "react-native";
import { OfflineHymnsSection } from "../downloads/OfflineHymnsSection";
import { useI18n } from "../../shared/i18n";
import {
  libraryGutter,
  MusicLibraryHeader,
  MusicLibraryView,
} from "./MusicLibraryView";
import { useRememberMusicRoute } from "./music-source";

export function DownloadedHymnsScreen({ focusId }: { focusId?: string }) {
  const { width } = useWindowDimensions();
  const { bi } = useI18n();
  useRememberMusicRoute("/music/downloads");
  return (
    <MusicLibraryView>
      <MusicLibraryHeader title={bi("已下载", "Downloaded")} back />
      <OfflineHymnsSection
        standalone
        focusId={focusId}
        contentContainerStyle={{
          paddingHorizontal: libraryGutter(width),
          paddingBottom: 24,
        }}
      />
    </MusicLibraryView>
  );
}
