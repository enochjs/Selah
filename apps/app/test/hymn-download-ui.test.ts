import React from "react";
import { beforeEach, expect, it } from "vitest";
import { draw, press, resetUI, ui } from "./helpers/learning-ui";
import { HymnDownloadButton } from "../src/features/downloads/HymnDownloadButton";
import { MusicCollectionScreen } from "../src/features/audio/MusicCollectionScreen";
import { OfflineHymnsSection } from "../src/features/downloads/OfflineHymnsSection";
import { useAppStore } from "../src/state/app-store";
import type { AudioTrack } from "../src/domain/models";

const hymn = {
  id: "new-song",
  titleZh: "新歌",
  titleEn: "New song",
  subtitleZh: "歌手",
  subtitleEn: "Artist",
  duration: 20,
  enabled: true,
  audioPath: `/api/audio/hymns/${"a".repeat(64)}.mp3`,
  lyrics: "[00:01]歌词",
};
const track: AudioTrack = {
  id: hymn.id,
  title: hymn.titleZh,
  subtitle: hymn.subtitleZh,
  source: { uri: `https://example.test${hymn.audioPath}` },
  artwork: 1,
  kind: "hymn",
  hymn,
};
const file = { path: hymn.audioPath, size: 1234, sha256: "a".repeat(64) };
const item = {
  kind: "hymn" as const,
  key: `hymn:${hymn.id}`,
  hymn,
  files: [file],
};
const plan = {
  chapters: [item],
  bytes: 1234,
  totalBytes: 1234,
  availableBytes: 9000,
};
const render = () => draw(React.createElement(HymnDownloadButton, { track }));
beforeEach(() => {
  resetUI();
  useAppStore.setState(useAppStore.getInitialState(), true);
  ui.prepareHymn.mockResolvedValue(plan);
});
it("confirms the song size and Wi-Fi preference before enqueueing without changing playback", async () => {
  render();
  await press("下载 新歌");
  expect(ui.prepareHymn).toHaveBeenCalledWith(hymn);
  expect(render()).toContain("音频与歌词离线可用");
  expect(ui.enqueue).not.toHaveBeenCalled();
  await press("开始下载");
  expect(ui.enqueue).toHaveBeenCalledWith(plan, true);
  expect(ui.playQueue).not.toHaveBeenCalled();
});
it("pauses an active transfer and resumes a failed song", async () => {
  ui.offline.chapters[item.key] = { ...item, status: "downloading" };
  render();
  await press("暂停下载 新歌");
  expect(ui.pauseDownload).toHaveBeenCalledWith([item.key]);
  ui.offline.chapters[item.key] = {
    ...item,
    status: "failed",
    error: "network",
  };
  render();
  await press("重试下载 新歌");
  expect(ui.resumeDownload).toHaveBeenCalledWith([item.key]);
});
it("requires confirmation before removing local audio and retains favorites and playlists", async () => {
  useAppStore
    .getState()
    .toggleFavoriteHymn({ id: hymn.id, title: hymn.titleZh });
  ui.offline.chapters[item.key] = { ...item, status: "complete" };
  render();
  await press("新歌 已下载 · 管理下载");
  expect(render()).toContain("收藏和歌单会保留");
  expect(ui.removeDownload).not.toHaveBeenCalled();
  await press("移除下载");
  expect(ui.removeDownload).toHaveBeenCalledWith([item.key]);
  expect(useAppStore.getState().favoriteHymns).toHaveLength(1);
});
it("shows a recoverable preparation error without starting a download", async () => {
  ui.prepareHymn.mockRejectedValueOnce(new Error("offline"));
  render();
  await press("下载 新歌");
  expect(render()).toContain("暂时无法准备下载");
  expect(ui.enqueue).not.toHaveBeenCalled();
});
it("selects or deselects a collection and confirms the downloadable songs as one batch", async () => {
  const secondHymn = { ...hymn, id: "second", titleZh: "第二首" };
  const savedHymn = { ...hymn, id: "saved", titleZh: "已保存的歌" };
  const savedKey = "hymn:saved";
  ui.hymns = [
    track,
    {
      ...track,
      id: secondHymn.id,
      title: secondHymn.titleZh,
      hymn: secondHymn,
    },
    { ...track, id: savedHymn.id, title: savedHymn.titleZh, hymn: savedHymn },
  ];
  ui.offline.chapters[savedKey] = {
    ...item,
    key: savedKey,
    hymn: savedHymn,
    status: "complete",
  };
  ui.prepareHymns.mockResolvedValue({ plan, skipped: 1 });
  const collection = () =>
    draw(React.createElement(MusicCollectionScreen, { kind: "catalog" }));
  collection();
  await press("批量下载");
  expect(collection()).toContain("已选 0 首");
  await press("选择 新歌");
  expect(collection()).toContain("已选 1 首");
  await press("全选");
  expect(collection()).toContain("已选 2 首");
  await press("取消全选");
  expect(collection()).toContain("已选 0 首");
  await press("全选");
  collection();
  await press("下载所选");
  expect(ui.prepareHymns).toHaveBeenCalledWith([hymn, secondHymn]);
  expect(collection()).toContain("1 首暂时无法下载");
  expect(ui.enqueue).not.toHaveBeenCalled();
  await press("开始下载");
  expect(ui.enqueue).toHaveBeenCalledExactlyOnceWith(plan, true);
  expect(ui.playQueue).not.toHaveBeenCalled();
  expect(collection()).toContain("批量下载");
});
it("lists downloaded songs independently of Bible language and plays only completed songs", async () => {
  ui.offline.chapters[item.key] = { ...item, status: "complete" };
  ui.offline.chapters["hymn:pending"] = {
    ...item,
    key: "hymn:pending",
    hymn: { ...hymn, id: "pending", titleZh: "未完成" },
    status: "paused",
  };
  const html = draw(React.createElement(OfflineHymnsSection));
  expect(html).toContain("2 首");
  expect(html).toContain("离线可用");
  expect(html).toContain("已暂停");
  await press("离线播放 新歌");
  expect(ui.playQueue).toHaveBeenCalledWith(
    [expect.objectContaining({ id: hymn.id })],
    0,
    undefined,
    undefined,
    { kind: "downloads" },
  );
  expect(
    ui.actions.find((action) => action.label === "离线播放 未完成")?.disabled,
  ).toBe(true);
});

it("shows completed songs out of the total in the standalone downloads list", () => {
  ui.offline.chapters[item.key] = { ...item, status: "complete" };
  const pending = {
    ...item,
    key: "hymn:pending",
    hymn: { ...hymn, id: "pending", titleZh: "未完成" },
  };
  ui.offline.chapters[pending.key] = { ...pending, status: "paused" };
  const section = () =>
    draw(React.createElement(OfflineHymnsSection, { standalone: true }));

  expect(section()).toContain("1 / 2 首已下载");
  ui.offline.chapters[pending.key] = { ...pending, status: "complete" };
  expect(section()).toContain("2 / 2 首已下载");
});

it("finds an English title in the Chinese interface and plays the filtered offline queue", async () => {
  const second = {
    ...item,
    key: "hymn:another",
    hymn: {
      ...hymn,
      id: "another",
      titleZh: "另一首",
      titleEn: "Another song",
    },
  };
  ui.offline.chapters[item.key] = { ...item, status: "complete" };
  ui.offline.chapters[second.key] = { ...second, status: "complete" };
  const section = () =>
    draw(React.createElement(OfflineHymnsSection, { standalone: true }));
  expect(section()).toContain("另一首");
  ui.inputs
    .find((input) => input.accessibilityLabel === "搜索歌名")
    ?.onChangeText("  NEW SONG ");
  expect(section()).not.toContain("另一首");
  await press("离线播放 新歌");
  expect(ui.playQueue).toHaveBeenCalledExactlyOnceWith(
    [expect.objectContaining({ id: hymn.id })],
    0,
    undefined,
    undefined,
    { kind: "downloads" },
  );
  await press("清除搜索");
  expect(section()).toContain("另一首");
});

it("searches all 126 download records beyond the first render window", () => {
  ui.offline.chapters = Object.fromEntries(
    Array.from({ length: 126 }, (_, index) => {
      const id = `song-${index + 1}`;
      const key = `hymn:${id}`;
      return [
        key,
        {
          ...item,
          key,
          hymn: {
            ...hymn,
            id,
            titleZh: `诗歌 ${index + 1}`,
            titleEn: `Song ${index + 1}`,
          },
          status: "complete",
        },
      ];
    }),
  );
  const section = () => draw(React.createElement(OfflineHymnsSection));
  const firstWindow = section();
  expect(firstWindow).toContain("126 首");
  expect(ui.listSizes).toEqual([126]);
  expect(firstWindow).not.toContain("诗歌 126");
  ui.inputs
    .find((input) => input.accessibilityLabel === "搜索歌名")!
    .onChangeText("song 126");
  expect(section()).toContain("诗歌 126");
  expect(ui.listSizes).toEqual([126, 1]);
});
