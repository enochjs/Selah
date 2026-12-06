import React from "react";
import { ScrollView, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { useI18n } from "../../shared/i18n";
import { useAudio } from "./AudioProvider";
import { useRememberMusicRoute } from "./music-source";
import { PlaylistBrowser } from "./PlaylistBrowser";
import { useCloudPlaylists } from "./useCloudPlaylists";
import {
  libraryGutter,
  MusicLibraryHeader,
  MusicLibraryView,
} from "./MusicLibraryView";

export function PlatformPlaylistsScreen() {
  useRememberMusicRoute("/music/playlists");
  const { width } = useWindowDimensions();
  const { bi } = useI18n();
  const audio = useAudio();
  const { items, status, refresh } = useCloudPlaylists();
  const activePlaylistId =
    audio.track?.kind === "hymn" && audio.queueSource?.kind === "cloud"
      ? audio.queueSource.id
      : undefined;
  return (
    <MusicLibraryView>
      <MusicLibraryHeader title={bi("平台歌单", "Selah playlists")} back />
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: libraryGutter(width),
          paddingBottom: 28,
        }}
      >
        <PlaylistBrowser
          playlists={items}
          status={status}
          activePlaylistId={activePlaylistId}
          playing={audio.playing}
          onRetry={() => void refresh()}
          onSelect={(id) =>
            router.push({
              pathname: "/music/collection",
              params: { kind: "cloud", id },
            })
          }
        />
      </ScrollView>
    </MusicLibraryView>
  );
}
