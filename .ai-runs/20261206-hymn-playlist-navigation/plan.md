# 实施方案：诗歌播放来源追踪与歌单回跳体验优化

run-id：`20261206-hymn-playlist-navigation` · 档位：**L** · 目标与验收：同目录 `goal.md`

> 给 coder：先读 `goal.md`、仓库根 `AGENTS.md` 与 `apps/app/AGENTS.md`。本任务重点是把整个音乐模块的“播放 → 看歌词 → 回歌单 → 跨 Tab 切回”打通成顺滑直觉的闭环，同时保持 Selah 安静、自然、克制的视觉质感。**重要：按 owner 指示，Selah 项目的代码直接真机验收即可，不用开启自动 review——完成实现、工程校验和真机验收后直接汇报结果，不要交接给 `bot:reviewer`。**

---

## 0. 工作区保护

当前 `main` 工作区存在上一轮 `20261206-hymn-artwork-luminous-reset` 未提交的封面资产修改（`apps/app/assets/**`、`tools/assets/generate-hymn-artwork.mjs`、`.ai-runs/20261206-hymn-artwork-luminous-reset/**`）。
- **严禁触碰、回滚或清理**上述文件，也不改 `apps/app/app.json` 版本号。
- **严禁执行** `git stash`、`git reset`、`git clean`、`git commit`、`git push`。

---

## 1. 改动文件清单（白名单）

| 文件 | 改动内容与原因 |
|---|---|
| `apps/app/src/domain/music-library.ts` | 新增 `HymnPlaybackSource` 类型、`sanitizeHymnPlaybackSource`、`isSameHymnPlaybackSource`；扩展 `LastHymnPlayback.source?: HymnPlaybackSource` 并兼容校验与恢复 |
| `apps/app/src/features/audio/music-source.ts`（新增） | 集中管理两件事：① 纯函数 `resolveHymnSourceTarget` + `useHymnSourceTarget` Hook（将 `source + hymnId` 解析为实时歌单名与跳转路由）；② 轻量的非持久化模块态 `rememberMusicRoute` / `getRememberedMusicRoute`（供跨 Tab 保留歌单页使用） |
| `apps/app/src/features/audio/AudioProvider.tsx` | 维护当前队列的 `queueSource: HymnPlaybackSource | null`；`playQueue` 新增可选第 5 参数 `source?: HymnPlaybackSource | null`；`recordHymnPlayback` 持久化 `source` |
| `apps/app/src/features/audio/LastHymnCard.tsx` | 展示来源歌单名与右箭头提示；拆分为左右独立可点击区（左侧主体跳对应歌单带 `focusId`、不自动播放；右侧圆钮原地续播/暂停、不跳 `/now-playing`） |
| `apps/app/src/features/audio/HymnPlayerScreen.tsx` | 顶栏居中标题在有有效 `sourceTarget` 时改为可点击的歌单回跳入口；向 `AudioControlsDialog` 传入 `sourceTitle` 与 `onOpenSource` |
| `apps/app/src/features/audio/AudioControlsDialog.tsx` | 新增可选 `sourceTitle?: string` 与 `onOpenSource?: () => void`；在队列视图顶部提供轻量「查看歌单 ›」入口，在设置视图底部操作区提供「返回歌单」（均走 `closeThen` 在弹窗收起后导航）；队列内切歌时保留 `audio.queueSource` |
| `apps/app/src/features/audio/PlayerBar.tsx` | 读取当前 `sourceTarget` 并传给内嵌 `AudioControlsDialog`，保证桌面端/弹窗也能一键回歌单 |
| `apps/app/src/features/audio/MusicCollectionScreen.tsx` | 接收 `focusId?: string`；记录当前停留路由；起播（「播放全部」与 `HymnList`）传入精确 `playbackSource`；支持按 `focusId` 自动定位滚动与冷启动高亮 |
| `apps/app/src/features/audio/HymnList.tsx` | 支持可选 `playbackSource?: HymnPlaybackSource` 透传给 `playQueue`；支持可选 `focusedId?: string`（未播放时也能高亮定位曲目）；补充 `onScrollToIndexFailed` 安全处理 |
| `apps/app/src/app/music/collection.tsx` | 读取路由参数 `focusId` 并传给 `MusicCollectionScreen`（保持 `key={`${kind}:${id}`}` 不因 `focusId` 变更重挂载） |
| `apps/app/src/app/music/downloads.tsx` | 读取路由参数 `focusId` 并传给 `DownloadedHymnsScreen` |
| `apps/app/src/features/audio/DownloadedHymnsScreen.tsx` | 接收 `focusId?: string` 透传给 `OfflineHymnsSection`；记录停留路由 `/music/downloads` |
| `apps/app/src/features/downloads/OfflineHymnsSection.tsx` | 起播传入 `{ kind: "downloads" }`；支持 `focusId` 自动滚动与柔和选中态高亮 |
| `apps/app/src/features/audio/MusicScreen.tsx` | 记录停留路由 `/music`；「我的歌单」与「平台歌单」入口呈现克制的当前活跃歌单标记 |
| `apps/app/src/features/audio/MusicLibraryView.tsx` | `MusicLibraryRow` 增加可选 `active?: boolean`、`playing?: boolean`，为当前播放歌单提供轻量视觉反馈 |
| `apps/app/src/features/audio/PlatformPlaylistsScreen.tsx` | 记录停留路由 `/music/playlists`；向 `PlaylistBrowser` 传入当前活跃平台歌单状态 |
| `apps/app/src/features/audio/PlaylistBrowser.tsx` | 活跃平台歌单在标题旁/下方增加克制的播放态轻提示（不遮挡封面） |
| `apps/app/src/features/audio/HymnSearchScreen.tsx` | 搜索点播单曲时向 `playQueue` 显式传 `null` 清空旧歌单来源（避免把上一张歌单误绑到搜索单曲上） |
| `apps/app/src/features/audio/LegacySongsPanel.tsx` | 播放历史本地录音时显式传 `null` 清空旧歌单来源 |
| `apps/app/src/features/home/HomeHighlights.tsx` | 首页「此刻的赞美」起播传入 `{ kind: "catalog" }`（其队列即全量歌库） |
| `apps/app/src/features/audio/FeaturedHymnCard.tsx` | 若调用 `playQueue`，传入 `{ kind: "catalog" }` 保持一致 |
| `apps/app/src/shared/Shell.tsx` | 切回「聆听」Tab 时优先 `router.navigate(rememberedMusicRoute)`；已在 `/music/*` 子页再点「聆听」时回到 `/music` 根页 |
| `apps/app/test/**` | 更新既有受 `LastHymnCard` / `playQueue` 参数影响的测试，并补充覆盖来源持久化、回跳路由、自动定位、歌词页顶栏、队列跳转与跨 Tab 保留的完整回归单测 |

---

## 2. 详细设计与实现步骤

### 步骤 1：领域层定义 `HymnPlaybackSource` 与兼容持久化（`src/domain/music-library.ts`）

```ts
export type HymnPlaybackSource =
  | { kind: "favorites" | "recent" | "catalog" | "downloads" }
  | { kind: "personal" | "cloud"; id: string; title?: string };
```

- 新增 `sanitizeHymnPlaybackSource(value: unknown): HymnPlaybackSource | undefined`：
  - `kind` 为 `"favorites" | "recent" | "catalog" | "downloads"` 直接返回 `{ kind }`；
  - `kind` 为 `"personal" | "cloud"` 时要求 `id` 为非空字符串（trim）；可选 `title` 为非空字符串（trim，截断 ≤ 80 字符）；
  - 其他任何非法形态返回 `undefined`（静默忽略，绝不导致整个 `LastHymnPlayback` 失效）。
- 新增 `isSameHymnPlaybackSource(a?: HymnPlaybackSource | null, b?: HymnPlaybackSource | null): boolean`，便于 UI 判断当前歌单是否活跃。
- 在 `LastHymnPlayback` 上新增可选字段 `source?: HymnPlaybackSource`，并在 `sanitizeLastHymnPlayback` 和 `restoreLastHymnPlayback` 中接入 `sanitizeHymnPlaybackSource`。

### 步骤 2：统一来源解析与跨 Tab 路由记忆（新增 `src/features/audio/music-source.ts`）

1. **目标解析纯函数 `resolveHymnSourceTarget`**：
   ```ts
   export interface ResolvedHymnSourceTarget {
     source: HymnPlaybackSource;
     title: string;
     route: Href;
     isFallback: boolean;
   }
   ```
   解析规则（严格按 owner 确认口径）：
   - `personal`：在 `musicPlaylists` 中按 `id` 查找 → 找到则用实时 `playlist.name`（重命名即时生效），路由 `{ pathname: "/music/collection", params: { kind: "personal", id, focusId: hymnId } }`；找不到（已删）则走兜底。
   - `cloud`：在 `cloudPlaylists` 中按 `id` 查找 → 找到则用当前语言实时 `titleZh`/`titleEn`，路由 `{ pathname: "/music/collection", params: { kind: "cloud", id, focusId: hymnId } }`；若 `cloudStatus === "loading"` 且有 `source.title`，临时展示 `source.title` 并仍指向该 `cloud` 路由避免闪烁；若加载完毕且不存在（已下线），走兜底。
   - `favorites` / `recent` / `catalog`：路由 `{ pathname: "/music/collection", params: { kind, focusId: hymnId } }`，标题分别取双语「我的收藏 / 最近播放 / 全部歌曲」。
   - `downloads`：路由 `{ pathname: "/music/downloads", params: { focusId: hymnId } }`，标题取双语「已下载」。
   - **统一兜底**：当 `source` 为空或已失效时，检查 `hymnId` 是否在 `catalog`（公开歌库）中：
     - 在歌库中 → 返回 `{ source: { kind: "catalog" }, title: bi("全部歌曲", "All songs"), route: { pathname: "/music/collection", params: { kind: "catalog", focusId: hymnId } }, isFallback: true }`；
     - 不在歌库中（历史本地录音）→ 返回 `null`。
2. **便捷 Hook `useHymnSourceTarget(source, hymnId)`**：封装 `useHymnCatalog`、`useCloudPlaylists`、`useAppStore(s => s.musicPlaylists)`、`useI18n`，供 `LastHymnCard`、`HymnPlayerScreen`、`PlayerBar` 复用，避免重复逻辑。
   - 注意：`useCloudPlaylists(source?.kind === "cloud")` 仅在需要解析云歌单时按需触发加载，避免无谓请求。
3. **非持久化音乐路由记忆**（`rememberMusicRoute` / `getRememberedMusicRoute` / `resetRememberedMusicRoute`）：
   - 保存在模块作用域变量中（默认 `"/music"`），不触发多余 React 重渲染，不污染 `Shell` 的 Zustand mock。
   - `MusicScreen`（`"/music"`）、`MusicCollectionScreen`（`{ pathname: "/music/collection", params: ... }`，**不记录 `focusId`**，避免切回 Tab 时重复自动滚动）、`PlatformPlaylistsScreen`（`"/music/playlists"`）、`DownloadedHymnsScreen`（`"/music/downloads"`）在聚焦时更新它；
   - `HymnSearchScreen` **不调用** `rememberMusicRoute`（搜索是临时态）。

### 步骤 3：`AudioProvider` 维护并持久化 `queueSource`（`src/features/audio/AudioProvider.tsx`）

- `AudioContextValue` 新增：
  - `queueSource: HymnPlaybackSource | null`
  - `playQueue(tracks: AudioTrack[], index?: number, repeat?: RepeatMode, startPosition?: number, source?: HymnPlaybackSource | null): void`
- 实现细节：
  - 同时维护 `queueSource` state 与 `queueSourceRef`（供 `recordHymnPlayback` 同步回调中读取最新值，避免闭包陈旧）。
  - `playQueue` 被调用时：
    - 若目标曲目 `target.kind !== "hymn"`（切去听经文），不覆盖之前已保存的 `lastHymnPlayback.source`，但将内存中的 `queueSource` 置为 `null`；
    - 若 `target.kind === "hymn"`：
      - 若 `source !== undefined`，更新 `queueSource = source`（`null` 表示明确无歌单来源，如搜索单曲/本地录音）；
      - 若 `source === undefined`（如 `AudioControlsDialog` 在当前同一队列内切歌），保留当前 `queueSourceRef.current`！
  - `recordHymnPlayback` 写入 `saveLastHymnPlayback` 时：
    - 若 `queueSourceRef.current` 非空，带上 `source: queueSourceRef.current`；否则不写 `source` 字段。
  - 在 `AudioProvider` 切到新歌单、点击曲目开始加载时，立即让 `queueSource` 生效（与 `setSelection` 同步），确保 UI 瞬间反馈。

### 步骤 4：改造 `LastHymnCard.tsx`（核心痛点）

- 确定当前用于展示与跳转的 `effectiveSource`：
  - 若 `isCurrent`（当前 `audio.track` 就是这张卡的歌），优先取 `audio.queueSource ?? saved.source`；
  - 否则取 `saved.source`。
- 调用 `useHymnSourceTarget(effectiveSource, saved.id)` 得到 `sourceTarget`。
- **交互拆分（播放态与暂停/上次播放态结构完全统一！）**：
  - 外层使用普通 `<View>`（卡片样式保持 16px 圆角、1px `c.border`、`c.surface`、内边距 14px，底部保留 3px 柔和进度条）；
  - 内部 `flexDirection: "row", alignItems: "center", gap: 10` 包含两个**并列、互不嵌套**的 `<Pressable>`：
    1. **左侧卡片主体（`flex: 1, minWidth: 0`）**：
       - `onPress`：若有 `sourceTarget`，调用 `router.push(sourceTarget.route)`（**不调用 `playQueue` / `toggle`，不自动出声**）；否则（历史本地录音，不在歌库中）调用 `handleResumeAndOpen()` 或 `router.push("/now-playing")`（若未播则先恢复本地音频再打开，若已播则直接打开 `/now-playing`）。
       - `accessibilityLabel`：有 `sourceTarget` 时为 `bi(\`打开歌单：${sourceTarget.title}，定位到 ${title}\`, \`Open playlist: ${sourceTarget.title}, locate ${title}\`)`，无歌单时为 `bi(\`打开播放器：${title}\`, \`Open player: ${title}\`)`。
       - **视觉排版（3 行紧凑，与原高度一致）**：
         - 第一行：`上次播放` / `正在播放`（`c.primary`, medium, 12px） + `· {timeLabel}`（`c.textMuted`, tabular-nums）；
         - 第二行：歌名 `{title}`（16px medium, `c.text`）；
         - 第三行：若有 `sourceTarget`，展示一行克制的来源提示：`[ListMusic 12px]` + `{sourceTarget.title}` + `[ChevronRight 13px]`（文字 12px `c.primary`，图标同色，`numberOfLines={1}`，视觉清晰传达“点此进歌单”且不增加高度）；无 `sourceTarget` 时保留原 `{subtitle}`。
    2. **右侧圆形播放/暂停键（`width: 44, height: 44` 点击热区，内嵌 40×40 `c.primary` 圆形图标）**：
       - `isPlaying` 时：`onPress={audio.toggle}`，显示 `Pause`；
       - 非播放态时：`onPress={() => void handleResumeInPlace()}`，显示 `Play`：
         - 若 `isCurrent`：直接 `audio.toggle()`（**不跳 `/now-playing`**）；
         - 否则恢复 `rate`、`volume`、`repeat`、`startPosition` 并调用 `audio.playQueue(resolved.queue, resolved.index, saved.repeat, startPosition, saved.source ?? null)`（**不跳 `/now-playing`**）；
         - 播放开始后底部 `PlayerBar` 自然浮现，用户随时点迷你条进歌词详情页。

### 步骤 5：打通 `HymnPlayerScreen.tsx`、`AudioControlsDialog.tsx` 与 `PlayerBar.tsx`

1. **`HymnPlayerScreen.tsx`**：
   - 当 `audio.track?.kind === "hymn"` 时，用 `useHymnSourceTarget(audio.queueSource, audio.track.id)` 解析 `sourceTarget`。
   - 顶栏中间区域：
     - 有 `sourceTarget` 时渲染居中 `<Pressable>`（`flex: 1, minHeight: 44, justifyContent: "center", alignItems: "center", paddingHorizontal: 8`）：
       - 上行眉标（10px, `color: c.textMuted`, `letterSpacing: 1`）：`bi("正在播放自", "PLAYING FROM")`；
       - 下行歌单名行（`flexDirection: "row", alignItems: "center", gap: 2, maxWidth: "100%"`）：`<Txt numberOfLines={1} style={{ fontSize: 13, lineHeight: 18, fontFamily: fonts.medium, color: c.primary, flexShrink: 1 }}>{sourceTarget.title}</Txt>` + `<ChevronRight size={14} color={c.primary} />`；
       - `accessibilityLabel`：`bi(\`返回歌单：${sourceTarget.title}\`, \`Back to playlist: ${sourceTarget.title}\`)`；
       - `onPress`：`() => router.navigate(sourceTarget.route)`。
       - 保持原视觉居中平衡（当右侧存在分享图标时沿用适当补偿或对称占位，确保长歌单名不与左右按钮挤压重叠）。
     - 无 `sourceTarget` 时保持原有静态文本 `bi("此刻 · 聆听", "NOW PLAYING")`。
   - 向 `AudioControlsDialog` 传入：
     - `sourceTitle={sourceTarget?.title}`
     - `onOpenSource={sourceTarget ? () => router.navigate(sourceTarget.route) : undefined}`
2. **`AudioControlsDialog.tsx`**：
   - 新增可选 props：`sourceTitle?: string`、`onOpenSource?: () => void`。
   - **队列视图（`section === "queue"`）**：
     - 当 `onOpenSource && sourceTitle` 存在时，在队列 `ScrollView` 上方放一个固定不随列表滚走的轻量条（`paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: 1, borderColor: c.border`）：
       - 左侧 `ListMusic`（15px, `c.primary`）+ `bi(\`查看歌单 · ${sourceTitle}\`, \`Open playlist · ${sourceTitle}\`)`（13px, `fonts.medium`, `c.primary`, `numberOfLines={1}`）；
       - 右侧 `ChevronRight`（15px, `c.primary`）；
       - 高度 ≥ 44dp；点击走 `closeThen(onOpenSource)`（确保弹窗 dismiss 动画完成后再切路由，iOS/Android 不卡顿）。
     - 当 `onOpenSource` 未传时（如独立单测或经文队列），完全不渲染该条，保持 100% 向后兼容。
   - **设置视图（`section === "settings"`）**：
     - 底部操作行（现行 `onLocate` 位置）：若无 `onLocate` 但有 `onOpenSource`，渲染同样轻量的 `ArrowUpRight` + `bi("返回歌单", "Go to playlist")`（点击走 `closeThen(onOpenSource)`）。
   - **队列内切歌**：`play(selected)` 在 `!context` 时传 `audio.queueSource`（或保持 `source` 为 `undefined` 由 `AudioProvider` 继承当前 `queueSource`），绝不清空歌单来源。
3. **`PlayerBar.tsx`**：
   - 当 `track?.kind === "hymn"` 时同样用 `useHymnSourceTarget(audio.queueSource, track.id)`，向其内置 `AudioControlsDialog` 传入 `sourceTitle` 与 `onOpenSource`（走 `router.navigate(sourceTarget.route)`），让宽屏迷你播放条弹出的队列也能直达歌单。

### 步骤 6：歌单页自动定位滚动 + 冷启动高亮 + 播放来源上报

1. **所有起播入口补齐 `source` 参数**：
   - `MusicCollectionScreen.tsx`：构造 `playbackSource: HymnPlaybackSource | undefined`：
     - `kind === "personal" && personal` → `{ kind: "personal", id: personal.id, title: personal.name }`
     - `kind === "cloud" && platform` → `{ kind: "cloud", id: platform.id, title: locale === "zh" ? platform.titleZh : platform.titleEn }`
     - `kind === "favorites" | "recent" | "catalog"` → `{ kind }`
     - 分别传给「播放全部」按钮的 `audio.playQueue(queue, 0, undefined, undefined, playbackSource)` 以及 `<HymnList playbackSource={playbackSource} ... />`。
     - 判断 `activeQueue` 时同时兼容 `isSameHymnPlaybackSource(audio.queueSource, playbackSource)` 或原有队列曲目逐项相等判断，避免不同歌单曲目偶然一致导致状态错乱。
   - `OfflineHymnsSection.tsx`：起播时传 `{ kind: "downloads" }`。
   - `HomeHighlights.tsx` / `FeaturedHymnCard.tsx`：起播时传 `{ kind: "catalog" }`。
   - `HymnSearchScreen.tsx` / `LegacySongsPanel.tsx`：起播时传 `null`（清空旧歌单来源）。
2. **`MusicCollectionScreen.tsx` & `HymnList.tsx` 自动滚动与聚焦高亮**：
   - `app/music/collection.tsx` 解析 `focusId` 传给 `MusicCollectionScreen`。
   - `MusicCollectionScreen` 持有 `listRef = useRef<FlatList<HymnReference>>(null)` 与 `scrolledFocusRef = useRef<string | null>(null)`：
     - 当 `focusId` 非空、列表 `visibleSongs` 已就绪、且 `scrolledFocusRef.current !== focusId` 时，查找 `targetIndex = visibleSongs.findIndex(s => s.id === focusId)`；
     - 若 `targetIndex >= 0`，标记 `scrolledFocusRef.current = focusId`，通过 `requestAnimationFrame` 调用 `listRef.current?.scrollToIndex({ index: targetIndex, viewPosition: 0.3, animated: false })`；
     - `HymnList` 内置 `onScrollToIndexFailed` 安全回退：先 `scrollToOffset({ offset: info.averageItemLength * info.index, animated: false })`，短暂延迟（如 120ms）后重试一次 `scrollToIndex`（包在 `try/catch` 中防边界异常）。
   - **冷启动定位高亮**：
     - `HymnList` 新增可选 `focusedId?: string`；
     - 当 `audio.track?.kind === "hymn"` 已有正在播放/暂停的曲目时，高亮跟随 `audio.track.id`；
     - 当 `audio.track` 为空（冷启动未播，用户从「上次播放」卡点进歌单）且 `focusedId === hymn.id` 时，使用同样柔和的 `c.primarySoft` 背景 + 左侧 `c.primary` 竖条高亮该曲目（注意 `accessibilityState={{ selected: current || focused }}`，但播放图标仍为 `Play`），让用户一眼锁定上次听的那一首！
3. **`DownloadedHymnsScreen.tsx` & `OfflineHymnsSection.tsx`**：
   - 同理接收 `focusId`，支持自动滚动（带 `onScrollToIndexFailed` 安全回退）并在未播放时给目标行加柔和 `c.primarySoft` 高亮。

### 步骤 7：歌单列表活跃态轻反馈 & 跨 Tab 保留歌单

1. **活跃歌单视觉标记（克制、不遮封面）**：
   - 计算当前活跃来源：`activeSource = audio.track?.kind === "hymn" ? audio.queueSource : null`。
   - `MusicLibraryView.tsx` 的 `MusicLibraryRow` 新增可选 `active?: boolean`、`playing?: boolean`：
     - `active` 时标题色改为 `c.primaryStrong`（`fonts.medium`），在右侧 `detail` 前展示一枚 14px `AudioLines` 图标（颜色 `c.primary`）。
   - `MusicScreen.tsx`：
     - 「我的歌单」每行传入 `active={isSameHymnPlaybackSource(activeSource, { kind: "personal", id: playlist.id })}`；
     - 「浏览歌库 → 全部歌曲」行传入 `active={activeSource?.kind === "catalog"}`；
     - 「浏览歌库 → 平台歌单」行在 `activeSource?.kind === "cloud"` 时，传入 `active={true}` 并在 `detail` 中展示当前播放的平台歌单实时名称（从 `cloud.items` 查找，兜底 `activeSource.title`），让用户不用点进二级页也知道正在听哪张平台歌单！
   - `PlatformPlaylistsScreen.tsx` & `PlaylistBrowser.tsx`：
     - 新增可选 `activePlaylistId?: string`、`playing?: boolean`；
     - 匹配的那张平台歌单在标题旁/下方展示极克制的 `AudioLines`（13px, `c.primary`）+ `bi("正在播放", "Now playing")` / `bi("当前歌单", "Active playlist")`，标题色 `c.primaryStrong`，**绝不在封面上叠放粗重角标**。
2. **跨 Tab 保留歌单（`Shell.tsx`）**：
   - 四个音乐常驻页（`MusicScreen`、`MusicCollectionScreen`、`PlatformPlaylistsScreen`、`DownloadedHymnsScreen`）通过 `useFocusEffect`（或 `useEffect`）调用 `rememberMusicRoute(...)`；
   - `Shell.tsx` 底部导航和侧边导航点击 `n.path === "/music"` 时：
     - 若当前**不在**音乐 Tab（`activePath !== "/music"`）：读取 `getRememberedMusicRoute()`，若为子页则调用 `router.navigate(remembered)` 恢复之前的歌单页，否则 `router.navigate("/music")`；
     - 若当前**已在**音乐子页（`activePath === "/music"` 且 `pathname !== "/music"`）：调用 `router.navigate("/music")` 返回聆听首页（并同步 `rememberMusicRoute("/music")`）。

---

## 3. 影响面与风险

- **既有单测对齐**：
  - `test/music-playlists-ui.test.ts` 中第 317–385 行原测试断言「点击 `LastHymnCard` 跳 `/now-playing`」，需更新为新交互（点卡片主体跳歌单不播放、点播放按钮原地续播不跳页）；另外几处 `toHaveBeenCalledWith(...)` 断言若 `playQueue` 多了第 5 参数，需一并更新断言精确校验 `source`。
  - `test/hymn-player-screen.test.ts` 需补充 mock `ChevronRight`（若在顶栏使用）与 `useHymnSourceTarget` / `useAudio().queueSource`，并新增顶栏回跳歌单与队列 `onOpenSource` 传递测试。
  - `test/hymn-list.test.ts`、`test/audio-controls-dialog.test.ts`、`test/reader-header.test.ts` 需回归确认无回归，并补新用例。
- **循环依赖风险**：`music-source.ts` 只依赖 `domain/music-library`、`useHymns`、`useCloudPlaylists`、`app-store`、`i18n`，不反向导入任何 Screen 或 `AudioProvider`，保持清晰单向依赖。
- **长列表滚动稳定性**：`FlatList.scrollToIndex` 在未测量行时可能抛异常，必须通过 `onScrollToIndexFailed` + 延迟重试 + `try/catch` 兜底，且仅在 `focusId` 首次到达时执行一次。
- **平台歌单冷启动未加载完时的闪烁**：通过 `HymnPlaybackSource.title` 快照兜底，加载中直接显示缓存标题、加载完无缝替换为当前语言实时标题。

---

## 4. 不做什么（范围边界）

- 不改服务端歌单/歌曲 API，不改任何音频文件或封面图片资产。
- 不改 `PlayerBar` 手机端现有单行高度和主控布局（避免违背 `AGENTS.md` 64dp 单行紧凑原则）。
- 不新增底部悬浮按钮、不改动圣经朗读和词汇复习流程。
- 不改 `app.json` 版本号，不做 `git commit` / `git push`。
- 不开启自动 review、不交接给 `bot:reviewer`（按 owner 指示直接真机验收）。

---

## 5. 视觉与交互验收清单（含真机回读步骤）

代码与单测全部通过后，在 Web（窄屏 390px + 宽屏 1280px）以及已连接的 Android 真机（若设备在线，按 `docs/native-device-build.md` 打包覆盖安装；若无设备则明确记录待真机验收）逐项核对以下动线：

| ID | 场景 | 验收检查点 |
|---|---|---|
| N1 | 平台歌单起播 → 回聆听首页 | `LastHymnCard` 清晰展示来源歌单名 + `›`；「平台歌单」行右侧同步显示当前歌单名与轻柔播放标记；整体对齐干净无拥挤 |
| N2 | `LastHymnCard` 左右热区分工（暂停/冷启动态） | 点右侧播放圆钮：原地从上次位置续播、底部迷你条出现、**不跳歌词页**；再点卡片主体：直接进入对应歌单页并自动滚到/高亮该曲、不重新触发播放 |
| N3 | `LastHymnCard` 播放态 | 点左侧主体进入对应歌单；点右侧暂停键原地暂停 |
| N4 | 全屏歌词页 `/now-playing` 回歌单 | 顶栏居中展示 `正在播放自` + `{歌单名} ›`，左右图标不挤压；点击顶栏直达对应歌单并定位到当前歌曲 |
| N5 | 歌词页队列弹窗 & 设置弹窗回歌单 | 打开右下角队列弹窗，顶部显示轻量「查看歌单 · {歌单名} ›」，点击后弹窗收起并平滑跳至歌单页；设置页「返回歌单」可用 |
| N6 | 长列表自动定位（126 首「全部歌曲」） | 播放第 80+ 首后回首页点卡片或从歌词页顶栏回跳，能稳定滚动到该首并高亮，无闪退/回弹，手动继续上下滑不受干扰 |
| N7 | 搜索单曲 / 已删歌单兜底 | 在搜索页点播一首歌，回聆听首页点卡片主体，平稳进入「全部歌曲」并定位到该歌；删除正在/上次听的个人歌单后点卡片，平稳兜底至「全部歌曲」不报错 |
| N8 | 跨 Tab 切回保留歌单 | 在某平台歌单页切到「圣经」Tab，再点底栏「聆听」回到该歌单页；在该歌单页再点一次「聆听」返回聆听首页 |
| N9 | 静夜深色主题 & 窄屏/大字号 | 卡片来源行、歌词页顶栏歌单名、歌单活跃标记在静夜主题下对比度清晰、无截断溢出、所有可点击区域 ≥ 44×44dp |

---

## 6. 验证命令

```bash
cd /Users/fenghe/enochjs/selah   # Node 22.13+
npm run typecheck --workspace @selah/app
npm run lint --workspace @selah/app
npx --workspace @selah/app vitest run \
  test/music-library.test.ts \
  test/music-playlists-ui.test.ts \
  test/hymn-player-screen.test.ts \
  test/hymn-list.test.ts \
  test/audio-controls-dialog.test.ts \
  test/player-bar-entry.test.ts \
  test/reader-header.test.ts
npm run verify
npm run build:app
```
