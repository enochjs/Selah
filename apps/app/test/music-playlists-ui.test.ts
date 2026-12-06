import React from "react";
import { beforeEach, expect, it } from "vitest";
import { draw, press, resetUI, ui } from "./helpers/learning-ui";
import { ChevronLeft } from "lucide-react-native";
import { useAppStore } from "../src/state/app-store";
import { HymnSearchScreen } from "../src/features/audio/HymnSearchScreen";
import { MusicCollectionScreen } from "../src/features/audio/MusicCollectionScreen";
import { PlatformPlaylistsScreen } from "../src/features/audio/PlatformPlaylistsScreen";
import { MusicScreen } from "../src/features/audio/MusicScreen";

beforeEach(() => {
  resetUI();
  useAppStore.setState(useAppStore.getInitialState(), true);
  ui.hymns = [
    {
      id: "grace",
      title: "奇异恩典",
      subtitle: "钢琴",
      kind: "hymn",
      source: 1,
      artwork: 1,
      duration: 265,
    },
    {
      id: "praise",
      title: "赞美",
      subtitle: "钢琴",
      kind: "hymn",
      source: 2,
      artwork: 1,
    },
  ];
  ui.playlists = [
    {
      id: "morning",
      titleZh: "清晨歌单",
      titleEn: "Morning",
      descriptionZh: "晨间赞美",
      descriptionEn: "Morning praise",
      cover: "morning",
      hymnIds: ["praise", "grace"],
      enabled: true,
    },
  ];
});
const render = () => draw(React.createElement(MusicScreen));
it("exposes search, favorites and recent listening before the song library", () => {
  const html = render();
  expect(html.indexOf("搜歌名、演唱者或一句歌词")).toBeGreaterThan(-1);
  expect(html.indexOf("我的收藏")).toBeLessThan(html.indexOf("全部歌曲"));
  expect(html.indexOf("最近播放")).toBeLessThan(html.indexOf("全部歌曲"));
  expect(html).not.toContain("奇异恩典");
  expect(ui.playQueue).not.toHaveBeenCalled();
});

it("opens a personal playlist as its own screen without starting playback", () => {
  const id = useAppStore.getState().createMusicPlaylist("清晨赞美")!;
  render();
  press("打开歌单 清晨赞美");
  expect(ui.push).toHaveBeenCalledWith({
    pathname: "/music/collection",
    params: { kind: "personal", id },
  });
  expect(ui.playQueue).not.toHaveBeenCalled();
});

it("keeps playback in the search screen and shows the actual matching lyric", () => {
  ui.hymns[0].lyrics = "[00:04.20]恩典永远不离开";
  const search = () => draw(React.createElement(HymnSearchScreen, {}));
  search();
  ui.inputs[0].onChangeText("永远不离开");
  expect(search()).toContain("恩典永远不离开");
  press("播放 奇异恩典");
  expect(ui.playQueue).toHaveBeenCalledWith(
    [ui.hymns[0]],
    0,
    undefined,
    undefined,
    null,
  );
  expect(ui.back).not.toHaveBeenCalled();
  expect(search()).toContain("恩典永远不离开");
});

it("batch-selects recordings across search queries and skips an already added recording", () => {
  const store = useAppStore.getState();
  const id = store.createMusicPlaylist("我的歌单")!;
  store.addPlaylistHymn(id, ui.hymns[0]);
  ui.hymns.push({ ...ui.hymns[1], id: "hope", title: "盼望" });
  const search = () =>
    draw(React.createElement(HymnSearchScreen, { playlistId: id }));
  expect(search()).toContain("已添加");
  expect(ui.actions.find(({ label }) => label === "奇异恩典")?.disabled).toBe(
    true,
  );
  press("赞美");
  search();
  ui.inputs[0].onChangeText("盼望");
  search();
  press("盼望");
  search();
  press("添加 2 首");
  expect(
    useAppStore.getState().musicPlaylists[0].hymns.map((hymn) => hymn.id),
  ).toEqual(["grace", "praise", "hope"]);
  expect(ui.back).toHaveBeenCalledOnce();
  expect(ui.playQueue).not.toHaveBeenCalled();
});

it("adds a song from search and can undo without replacing playback", () => {
  const id = useAppStore.getState().createMusicPlaylist("清晨赞美")!;
  const search = () => draw(React.createElement(HymnSearchScreen, {}));
  search();
  ui.inputs[0].onChangeText("恩典");
  search();
  press("更多操作 奇异恩典");
  search();
  press("添加到歌单");
  search();
  ui.dialogs.find((dialog) => dialog.title === "奇异恩典")?.onDismiss?.();
  search();
  press("加入 清晨赞美");
  expect(
    useAppStore.getState().musicPlaylists.find((p) => p.id === id)?.hymns,
  ).toEqual([{ id: "grace", title: "奇异恩典" }]);
  useAppStore.getState().toastAction?.run();
  expect(useAppStore.getState().musicPlaylists[0].hymns).toEqual([]);
  expect(ui.playQueue).not.toHaveBeenCalled();
});

it("retains unavailable favorites and skips them in playback", () => {
  const store = useAppStore.getState();
  store.toggleFavoriteHymn({ id: "gone", title: "旧诗歌" });
  store.toggleFavoriteHymn({ id: "grace", title: "旧名称" });
  const html = draw(
    React.createElement(MusicCollectionScreen, { kind: "favorites" }),
  );
  expect(html).toContain("旧诗歌");
  expect(html).toContain("暂不可用");
  press("播放 奇异恩典");
  expect(ui.playQueue).toHaveBeenCalledWith(
    [ui.hymns[0]],
    0,
    undefined,
    undefined,
    { kind: "favorites" },
  );
  expect(useAppStore.getState().favoriteHymns).toHaveLength(2);
});

it("offers a bounded view of a large catalog and keeps the correct song order", () => {
  ui.hymns = Array.from({ length: 131 }, (_, index) => ({
    ...ui.hymns[0],
    id: `song-${index}`,
    title: `歌曲 ${index}`,
  }));
  ui.listStart = 120;
  draw(React.createElement(MusicCollectionScreen, { kind: "catalog" }));
  expect(ui.listSizes.at(-1)).toBe(131);
  expect(
    ui.actions.filter((action) => action.label.startsWith("更多操作 歌曲"))
      .length,
  ).toBeLessThanOrEqual(12);
  press("播放 歌曲 125");
  expect(ui.playQueue).toHaveBeenCalledWith(
    ui.hymns,
    125,
    undefined,
    undefined,
    { kind: "catalog" },
  );
});

it("opens a platform collection in curated order without playing it on entry", () => {
  draw(React.createElement(PlatformPlaylistsScreen));
  press("打开歌单 清晨歌单");
  expect(ui.push).toHaveBeenCalledWith({
    pathname: "/music/collection",
    params: { kind: "cloud", id: "morning" },
  });
  draw(
    React.createElement(MusicCollectionScreen, {
      kind: "cloud",
      id: "morning",
    }),
  );
  expect(ui.playQueue).not.toHaveBeenCalled();
  press("播放全部");
  expect(ui.playQueue).toHaveBeenCalledWith(
    [ui.hymns[1], ui.hymns[0]],
    0,
    undefined,
    undefined,
    { kind: "cloud", id: "morning", title: "清晨歌单" },
  );
});

it("contains all eight playlist images within their card frames", () => {
  const template = ui.playlists[0];
  ui.playlists = Array.from({ length: 8 }, (_, index) => ({
    ...template,
    id: `playlist-${index}`,
    titleZh: `歌单 ${index + 1}`,
    cover: (["morning", "lake", "mountains"] as const)[index % 3],
  }));
  draw(React.createElement(PlatformPlaylistsScreen));
  expect(ui.images).toHaveLength(8);
  for (const image of ui.images) {
    expect(image.resizeMode).toBe("cover");
    expect(image.style).toMatchObject({
      position: "absolute",
      width: "100%",
      height: "100%",
    });
  }
  press("打开歌单 歌单 8");
  expect(ui.push).toHaveBeenCalledWith({
    pathname: "/music/collection",
    params: { kind: "cloud", id: "playlist-7" },
  });
});

it("binds a distinct cover to each curated playlist across locales", () => {
  const ids = [
    "playlist-cfc782dd-7f95-44e0-ab30-7ab7882b6586",
    "playlist-cd9d3057-9e29-40fa-a3b7-aafa51e5e868",
    "playlist-7c48ba8d-09a5-4e8b-8788-8e60582bca0d",
    "playlist-88004ec5-f94d-4a19-9945-e55ab6bcb04a",
    "playlist-79ba08b8-ae03-4ec0-a315-00d0eb7f6ba3",
    "playlist-a2baaedb-02bd-4e9a-8254-6a5c0d77148f",
    "playlist-a8cd7188-8745-45e0-bff6-3eb7e8c6ae03",
    "playlist-bf4eac44-ff54-4e24-a756-5037ccdeee46",
  ];
  const legacy = ui.playlists[0];
  ui.playlists = [...ids.map((id) => ({ ...legacy, id })), legacy];

  draw(React.createElement(PlatformPlaylistsScreen));
  const sources = ui.images.map(({ source }) => source);
  expect(new Set(sources).size).toBe(ids.length + 1);
  expect(sources.at(-1)).toBe(1);

  ui.locale = "en";
  ui.playlists.reverse();
  draw(React.createElement(PlatformPlaylistsScreen));
  expect(ui.images.map(({ source }) => source)).toEqual(sources.reverse());
});

it("uses the same chevron and returns one screen at a time in the listening library", () => {
  const screens = [
    React.createElement(PlatformPlaylistsScreen),
    React.createElement(MusicCollectionScreen, {
      kind: "cloud",
      id: "morning",
    }),
    React.createElement(HymnSearchScreen),
  ];
  for (const screen of screens) {
    ui.cells = [];
    draw(screen);
    expect(ui.actions.find(({ label }) => label === "返回")?.icon).toBe(
      ChevronLeft,
    );
    press("返回");
  }
  expect(ui.back).toHaveBeenCalledTimes(screens.length);
  expect(ui.replace).not.toHaveBeenCalled();

  ui.canGoBack = false;
  draw(React.createElement(PlatformPlaylistsScreen));
  press("返回");
  expect(ui.replace).toHaveBeenCalledExactlyOnceWith("/music");
});

it("renames and deletes a playlist from Edit without removing saved songs", () => {
  const store = useAppStore.getState();
  const id = store.createMusicPlaylist("旧名称")!;
  store.addPlaylistHymn(id, ui.hymns[0]);
  store.toggleFavoriteHymn(ui.hymns[0]);
  const collection = () =>
    draw(React.createElement(MusicCollectionScreen, { kind: "personal", id }));
  collection();
  press("编辑");
  collection();
  press("重命名");
  collection();
  ui.inputs
    .find((item) => item.accessibilityLabel === "歌单名称")!
    .onChangeText("新名称");
  collection();
  press("保存名称");
  expect(collection()).toContain("新名称");
  press("删除歌单");
  collection();
  press("确认删除歌单");
  expect(useAppStore.getState().musicPlaylists).toEqual([]);
  expect(useAppStore.getState().favoriteHymns).toHaveLength(1);
  expect(ui.back).toHaveBeenCalledOnce();
});

it("can refresh both libraries from a cached home screen", async () => {
  ui.hymnStatus = "offline";
  expect(render()).toContain("已缓存的内容");
  await press("重试");
  expect(ui.refreshHymns).toHaveBeenCalledOnce();
  expect(ui.refreshPlaylists).toHaveBeenCalledOnce();
});

it("opens downloaded hymns from the listening home", () => {
  render();
  press("已下载");
  expect(ui.push).toHaveBeenCalledWith("/music/downloads");
});

it("pauses and resumes the active favorites queue without starting over", () => {
  const store = useAppStore.getState();
  for (const song of ui.hymns) store.toggleFavoriteHymn(song);
  ui.audioTrack = ui.hymns[1];
  ui.audioQueue = ui.hymns;
  const favorites = () =>
    draw(React.createElement(MusicCollectionScreen, { kind: "favorites" }));
  expect(favorites()).toContain("2 首");
  press("暂停歌单");
  expect(ui.toggle).toHaveBeenCalledOnce();
  ui.audioPlaying = false;
  favorites();
  press("继续播放歌单");
  expect(ui.toggle).toHaveBeenCalledTimes(2);
  expect(ui.playQueue).not.toHaveBeenCalled();
});

it("plays the whole collection when the same recording came from a different queue", () => {
  for (const song of ui.hymns) useAppStore.getState().toggleFavoriteHymn(song);
  ui.audioTrack = ui.hymns[1];
  ui.audioQueue = [ui.hymns[1]];
  draw(React.createElement(MusicCollectionScreen, { kind: "favorites" }));
  press("播放全部");
  expect(ui.playQueue).toHaveBeenCalledExactlyOnceWith(
    ui.hymns,
    0,
    undefined,
    undefined,
    { kind: "favorites" },
  );
  expect(ui.toggle).not.toHaveBeenCalled();
});

it("shows the last played hymn and source playlist on the listening screen, resumes in place, and opens source playlist from card body", () => {
  useAppStore.getState().saveLastHymnPlayback({
    id: "grace",
    title: "奇异恩典",
    position: 83,
    duration: 265,
    queueIds: ["praise", "grace"],
    repeat: "shuffle",
    rate: 1.25,
    volume: 0.6,
    source: { kind: "cloud", id: "morning", title: "清晨歌单" },
    updatedAt: 1000,
  });
  const html = render();
  expect(html).toContain("上次播放");
  expect(html).toContain("奇异恩典");
  expect(html).toContain("1:23 / 4:25");
  expect(html).toContain("清晨歌单");

  // Right play circle resumes in place without navigating to /now-playing
  press("继续播放 奇异恩典，从 1:23 开始");
  expect(ui.setRate).toHaveBeenCalledExactlyOnceWith(1.25);
  expect(ui.setVolume).toHaveBeenCalledExactlyOnceWith(0.6);
  expect(ui.playQueue).toHaveBeenCalledExactlyOnceWith(
    [ui.hymns[1], ui.hymns[0]],
    1,
    "shuffle",
    83,
    { kind: "cloud", id: "morning", title: "清晨歌单" },
  );
  expect(ui.push).not.toHaveBeenCalled();
  expect(ui.navigate).not.toHaveBeenCalled();

  // Left card body navigates to the source playlist with focusId without playing
  ui.playQueue.mockClear();
  press("打开歌单：清晨歌单，定位到 奇异恩典");
  expect(ui.push).toHaveBeenCalledExactlyOnceWith({
    pathname: "/music/collection",
    params: { kind: "cloud", id: "morning", focusId: "grace" },
  });
  expect(ui.playQueue).not.toHaveBeenCalled();
  expect(ui.toggle).not.toHaveBeenCalled();
});

it("falls back to catalog playlist when source is absent or deleted, and separates play/pause from playlist navigation", () => {
  useAppStore.getState().rememberHymn({ id: "grace", title: "奇异恩典" }, 1000);
  const html = render();
  expect(html).toContain("上次播放");
  expect(html).toContain("奇异恩典");
  expect(html).toContain("4:25");
  expect(html).toContain("全部歌曲");

  // Cold-start right button resumes in place without jumping to /now-playing
  press("继续播放 奇异恩典");
  expect(ui.playQueue).toHaveBeenCalledExactlyOnceWith(
    ui.hymns,
    0,
    undefined,
    0,
    null,
  );
  expect(ui.push).not.toHaveBeenCalled();

  // Left body navigates to All songs catalog with focusId
  ui.playQueue.mockClear();
  press("打开歌单：全部歌曲，定位到 奇异恩典");
  expect(ui.push).toHaveBeenCalledExactlyOnceWith({
    pathname: "/music/collection",
    params: { kind: "catalog", focusId: "grace" },
  });
  expect(ui.playQueue).not.toHaveBeenCalled();

  // When already active and paused, right button resumes in place without navigating
  ui.playQueue.mockClear();
  ui.push.mockClear();
  ui.audioTrack = ui.hymns[0];
  ui.audioQueueSource = { kind: "favorites" };
  ui.audioPlaying = false;
  const pausedHtml = render();
  expect(pausedHtml).toContain("我的收藏");
  press("继续播放 奇异恩典");
  expect(ui.toggle).toHaveBeenCalledOnce();
  expect(ui.playQueue).not.toHaveBeenCalled();
  expect(ui.push).not.toHaveBeenCalled();

  // When already active and playing, left card body opens source playlist and Pause button pauses in place
  ui.toggle.mockClear();
  ui.push.mockClear();
  ui.audioPlaying = true;
  const playingHtml = render();
  expect(playingHtml).toContain("正在播放");
  press("打开歌单：我的收藏，定位到 奇异恩典");
  expect(ui.push).toHaveBeenCalledExactlyOnceWith({
    pathname: "/music/collection",
    params: { kind: "favorites", focusId: "grace" },
  });
  expect(ui.toggle).not.toHaveBeenCalled();

  ui.push.mockClear();
  press("暂停 奇异恩典");
  expect(ui.toggle).toHaveBeenCalledOnce();
  expect(ui.push).not.toHaveBeenCalled();
});

it("falls back to catalog when a saved personal playlist was deleted, and shows active playlist cues", () => {
  const store = useAppStore.getState();
  const deletedId = store.createMusicPlaylist("临时歌单")!;
  store.saveLastHymnPlayback({
    id: "grace",
    title: "奇异恩典",
    position: 30,
    duration: 265,
    source: { kind: "personal", id: deletedId, title: "临时歌单" },
    updatedAt: 1000,
  });
  store.deleteMusicPlaylist(deletedId);

  const html = render();
  expect(html).toContain("全部歌曲");
  press("打开歌单：全部歌曲，定位到 奇异恩典");
  expect(ui.push).toHaveBeenCalledExactlyOnceWith({
    pathname: "/music/collection",
    params: { kind: "catalog", focusId: "grace" },
  });

  // Active cloud playlist shows title on MusicScreen and status cue on PlatformPlaylistsScreen
  ui.audioTrack = ui.hymns[0];
  ui.audioQueueSource = { kind: "cloud", id: "morning", title: "清晨歌单" };
  ui.audioPlaying = true;
  const activeHomeHtml = render();
  expect(activeHomeHtml).toContain("平台歌单");
  expect(activeHomeHtml).toContain("清晨歌单");

  const activePlatformHtml = draw(React.createElement(PlatformPlaylistsScreen));
  expect(activePlatformHtml).toContain("正在播放");

  ui.audioPlaying = false;
  const pausedPlatformHtml = draw(React.createElement(PlatformPlaylistsScreen));
  expect(pausedPlatformHtml).toContain("当前歌单");
});

it("falls back to /now-playing on LastHymnCard for legacy local recordings outside the catalog", () => {
  const store = useAppStore.getState();
  store.addSong({
    id: "local-rec",
    title: "本地录音",
    uri: "library:local-rec",
    addedAt: "2026-11-01",
  });
  store.saveLastHymnPlayback({
    id: "local-rec",
    title: "本地录音",
    position: 10,
    updatedAt: 1000,
  });
  ui.audioTrack = {
    id: "local-rec",
    title: "本地录音",
    subtitle: "历史本地录音",
    kind: "hymn",
    source: { uri: "file:///local.mp3" },
    artwork: 1,
  };
  ui.audioQueueSource = null;
  ui.audioPlaying = true;

  render();
  press("打开播放器：本地录音");
  expect(ui.push).toHaveBeenCalledExactlyOnceWith("/now-playing");
});

it("hides the last played card when the saved hymn is no longer available", () => {
  useAppStore.getState().saveLastHymnPlayback({
    id: "removed-song",
    title: "已下架",
    position: 30,
    duration: 180,
    updatedAt: 1000,
  });
  const html = render();
  expect(html).not.toContain("已下架");
  expect(html).not.toContain("上次播放");
});
