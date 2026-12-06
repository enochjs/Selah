import { useMemo } from "react";
import type { Href } from "expo-router";
import type { Locale } from "../../domain/models";
import type {
  CloudPlaylist,
  HymnPlaybackSource,
  MusicPlaylist,
} from "../../domain/music-library";
import { useI18n } from "../../shared/i18n";
import { useAppStore } from "../../state/app-store";
import { useCloudPlaylists } from "./useCloudPlaylists";
import { useHymnCatalog } from "./useHymns";

export interface ResolvedHymnSourceTarget {
  source: HymnPlaybackSource;
  title: string;
  route: Href;
  isFallback: boolean;
}

export function resolveHymnSourceTarget({
  source,
  hymnId,
  catalogIds,
  musicPlaylists,
  cloudPlaylists,
  cloudStatus,
  locale,
  bi,
}: {
  source?: HymnPlaybackSource | null;
  hymnId?: string | null;
  catalogIds: ReadonlySet<string>;
  musicPlaylists: readonly MusicPlaylist[];
  cloudPlaylists: readonly CloudPlaylist[];
  cloudStatus: "loading" | "ready" | "offline";
  locale: Locale;
  bi: (zh: string, en: string) => string;
}): ResolvedHymnSourceTarget | null {
  const focusParam = hymnId ? { focusId: hymnId } : {};

  if (source?.kind === "personal") {
    const playlist = musicPlaylists.find((item) => item.id === source.id);
    if (playlist) {
      return {
        source: { kind: "personal", id: playlist.id, title: playlist.name },
        title: playlist.name,
        route: {
          pathname: "/music/collection",
          params: { kind: "personal", id: playlist.id, ...focusParam },
        },
        isFallback: false,
      };
    }
  } else if (source?.kind === "cloud") {
    const playlist = cloudPlaylists.find((item) => item.id === source.id);
    if (playlist) {
      const title = locale === "zh" ? playlist.titleZh : playlist.titleEn;
      return {
        source: { kind: "cloud", id: playlist.id, title },
        title,
        route: {
          pathname: "/music/collection",
          params: { kind: "cloud", id: playlist.id, ...focusParam },
        },
        isFallback: false,
      };
    }
    if (cloudStatus === "loading" && source.title) {
      return {
        source,
        title: source.title,
        route: {
          pathname: "/music/collection",
          params: { kind: "cloud", id: source.id, ...focusParam },
        },
        isFallback: false,
      };
    }
  } else if (source?.kind === "favorites") {
    return {
      source,
      title: bi("我的收藏", "Favorites"),
      route: {
        pathname: "/music/collection",
        params: { kind: "favorites", ...focusParam },
      },
      isFallback: false,
    };
  } else if (source?.kind === "recent") {
    return {
      source,
      title: bi("最近播放", "Recently played"),
      route: {
        pathname: "/music/collection",
        params: { kind: "recent", ...focusParam },
      },
      isFallback: false,
    };
  } else if (source?.kind === "catalog") {
    return {
      source,
      title: bi("全部歌曲", "All songs"),
      route: {
        pathname: "/music/collection",
        params: { kind: "catalog", ...focusParam },
      },
      isFallback: false,
    };
  } else if (source?.kind === "downloads") {
    return {
      source,
      title: bi("已下载", "Downloaded"),
      route: hymnId
        ? { pathname: "/music/downloads", params: { focusId: hymnId } }
        : "/music/downloads",
      isFallback: false,
    };
  }

  if (hymnId && catalogIds.has(hymnId)) {
    return {
      source: { kind: "catalog" },
      title: bi("全部歌曲", "All songs"),
      route: {
        pathname: "/music/collection",
        params: { kind: "catalog", focusId: hymnId },
      },
      isFallback: true,
    };
  }

  return null;
}

export function useHymnSourceTarget(
  source: HymnPlaybackSource | null | undefined,
  hymnId: string | null | undefined,
  knownCatalogIds?: ReadonlySet<string>,
): ResolvedHymnSourceTarget | null {
  const { bi, locale } = useI18n();
  const musicPlaylists = useAppStore((s) => s.musicPlaylists);
  const catalog = useHymnCatalog(locale);
  const cloud = useCloudPlaylists(source?.kind === "cloud");
  const catalogIds = useMemo(
    () => knownCatalogIds ?? new Set(catalog.tracks.map((track) => track.id)),
    [knownCatalogIds, catalog.tracks],
  );
  return useMemo(
    () =>
      resolveHymnSourceTarget({
        source,
        hymnId,
        catalogIds,
        musicPlaylists,
        cloudPlaylists: cloud.items,
        cloudStatus: cloud.status,
        locale,
        bi,
      }),
    [
      source,
      hymnId,
      catalogIds,
      musicPlaylists,
      cloud.items,
      cloud.status,
      locale,
      bi,
    ],
  );
}

export {
  getRememberedMusicRoute,
  rememberMusicRoute,
  resetRememberedMusicRoute,
  useRememberMusicRoute,
} from "./music-route-memory";
