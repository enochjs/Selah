# 诗歌播放来源追踪与歌单回跳体验优化

run-id：`20261206-hymn-playlist-navigation`
仓库：`/Users/fenghe/enochjs/selah`（分支 `main`，当前工作区存在上一轮 `20261206-hymn-artwork-luminous-reset` 未提交的封面资产改动，实施时严禁误触或回滚）

## 需求原意

用户反馈「聆听」模块中从上次播放/播放中回到当前歌单的操作非常不顺畅：
1. 点击聆听首页「上次播放 / 正在播放」卡片（`LastHymnCard`）会直接跳转全屏歌曲详情（`/now-playing`），无法回到对应的歌单；
2. 全屏歌词页顶部固定显示不可点击的「此刻 · 聆听」，播放队列弹窗里也没有返回歌单的入口，整个歌曲体验缺少“回到当前歌单”的路径；
3. 在歌单页切去「圣经」等其他 Tab 后，再点底栏「聆听」会被重置回聆听首页，丢失之前停留的歌单。

owner 已确认全部优化方向与口径（2026-12-06）：
1. **底层记录播放来源（`HymnPlaybackSource`）**：从歌单/列表起播时记录来源上下文并随 `lastHymnPlayback` 持久化；
2. **「上次播放 / 正在播放」卡片拆分职责**：
   - 展示对应歌单名与进入提示；
   - **点卡片主体** → 直接打开对应歌单页并自动定位/高亮该曲，**不自动出声**；
   - **点右侧播放/暂停圆钮** → 原地续播或暂停，**不强制跳歌词详情页**（想看歌词点底部迷你播放条 `PlayerBar`）；
3. **无明确歌单来源时的兜底规则**：如从「搜索」直接点播单曲、旧缓存无来源字段、或原歌单已删除/下线时，若歌曲仍在歌库中，统一兜底跳转到「全部歌曲」并定位该曲；仅在历史本地录音（不在歌库中）时降级跳转 `/now-playing`；
4. **全屏歌词页 & 播放队列补齐回歌单入口**：顶栏显示可点击的当前歌单名；队列弹窗顶部提供轻量「查看歌单」入口，设置面板提供「返回歌单」入口；
5. **歌单列表自动定位与播放态轻反馈**：跳入歌单时自动滚到目标歌曲并高亮（冷启动未播时也高亮）；在「我的歌单」「平台歌单」中为当前活跃歌单提供克制的播放态标记；
6. **跨 Tab 保持歌单位置**：切去「圣经/首页/我的」后再点「聆听」，恢复刚才停留的歌单子页；仅在「聆听」子页内再次点击「聆听」Tab 时返回聆听首页；
7. **免自动 review，直接真机验收**：owner 明确指定 Selah 项目代码直接真机验收即可，**本轮不开启自动 review，实现、工程校验与真机验收完成后直接汇报结果，不交 reviewer**。

## 约束

1. 遵守仓库根 `AGENTS.md` 与 `apps/app/AGENTS.md`（界面设计、审美克制、可访问性 44×44dp 点击热区、双语 `bi()`、窄屏/字体缩放/深色静夜主题兼容、Clean Architecture 依赖方向）。
2. 不新增任何 npm 依赖，不改服务端接口或数据库，不改 `PlaybackCheckpoint` v1 既有校验兼容性。
3. 持久化兼容：旧版客户端保存的 `lastHymnPlayback`（无 `source` 字段）必须无报错平滑恢复；遇到未知/损坏的 `source` 结构时静默忽略 `source`（保留其余播放进度数据），不得丢弃记录。
4. **视觉克制红线**：遵循 Selah 安静自然克制风格，不加粗笨实心按钮或漂浮遮挡封面的不透明角标；`LastHymnCard`、`HymnPlayerScreen` 顶栏与 `PlaylistBrowser` 的改动须与橄榄浅色及静夜深色主题均协调耐看。
5. **工作区保护**：严禁触碰或回滚当前工作区已有的 `apps/app/assets/**`、`tools/assets/generate-hymn-artwork.mjs`、`.ai-runs/20261206-hymn-artwork-luminous-reset/**`；不修改 `apps/app/app.json` 版本号，不做 `git commit` / `git push`。

## 验收标准（可测试）

### A. 领域模型与持久化
- A1 `src/domain/music-library.ts` 定义 `HymnPlaybackSource`（覆盖 `cloud` / `personal` / `favorites` / `recent` / `catalog` / `downloads`）并扩展 `LastHymnPlayback.source?: HymnPlaybackSource`。
- A2 `sanitizeLastHymnPlayback` / `restoreLastHymnPlayback` 正确校验与持久化 `source`：合法值保留，非法/缺字段值自动剔除 `source` 而不影响 `id`/`position`/`queueIds` 等恢复；旧版无 `source` 数据 100% 兼容恢复。
- A3 纯函数 `resolveHymnSourceTarget` 统一解析目标路由与展示名：
  - 个人歌单优先取实时名称（重命名后同步更新）；歌单已删除时降级至 `catalog`（若曲目在歌库）；
  - 平台歌单优先取当前语言实时名称，加载中回退已保存标题，下线时降级至 `catalog`；
  - 收藏 / 最近播放 / 全部歌曲 / 已下载分别解析到对应路由并附带 `focusId`；
  - 搜索点播单曲或无来源时，若曲目在歌库则兜底至 `catalog`（带 `focusId`），若仅历史本地录音则返回 `null`。

### B. 播放来源采集与状态保持
- B1 从 `MusicCollectionScreen`（点击单曲或「播放全部」）、`OfflineHymnsSection`（已下载）、`HomeHighlights`（首页推荐）起播时，均把对应 `HymnPlaybackSource` 写入 `AudioProvider` 并随 `recordHymnPlayback` 持久化到 `lastHymnPlayback`。
- B2 从 `HymnSearchScreen` 或 `LegacySongsPanel` 起播时清空旧的歌单来源（避免串歌单）。
- B3 在 `AudioControlsDialog` 播放队列中切换同一队列内其他歌曲、切下一首/上一首或播放结束后重播，均保持当前 `queueSource` 不丢失。
- B4 通过 `LastHymnCard` 右侧播放按钮恢复上次播放时，保留其 `saved.source`。

### C. 「上次播放 / 正在播放」卡片交互（`LastHymnCard`）
- C1 卡片明确展示对应歌单/列表来源（如 `晨间灵修 ›` 或 `全部歌曲 ›`）；历史本地录音无歌单时保留原副标题。
- C2 **无论播放中还是暂停/上次播放态**，卡片左右热区独立、互不嵌套：
  - 点左侧主体 → 跳转到 `resolveHymnSourceTarget` 对应的歌单页（携带 `focusId`），**不触发 `playQueue` 或 `toggle`**（不自动出声）；仅当目标为 `null`（历史本地录音）时降级跳转 `/now-playing`；
  - 点右侧圆形播放/暂停键 → 暂停或原地续播（恢复队列、位置、倍速、音量、循环模式），**不调用 `router.push("/now-playing")`**。

### D. 全屏歌曲详情页与播放队列回歌单（`HymnPlayerScreen` / `AudioControlsDialog` / `PlayerBar`）
- D1 `HymnPlayerScreen` 顶栏在存在有效 `sourceTarget` 时，居中展示可点击的当前歌单名（含紧凑眉标与右箭头，点击区域高度 ≥ 44dp），点击通过 `router.navigate` 跳转对应歌单并携带 `focusId`；无有效来源时保持原「此刻 · 聆听」纯文本。
- D2 `HymnPlayerScreen` 和 `PlayerBar` 均将当前歌单跳转回调传给 `AudioControlsDialog`：
  - 队列视图顶部出现轻量「查看歌单 · {歌单名} ›」入口，关闭弹窗后跳至对应歌单页；
  - 设置视图底部操作区出现「返回歌单」入口（与经文朗读「返回内容」体验对称）；
  - 未传该回调时（如独立弹窗或经文场景）保持原样，不破坏现有单测。

### E. 歌单页自动定位、高亮与歌单活跃态提示
- E1 `MusicCollectionScreen` 与 `DownloadedHymnsScreen` 接收 `focusId` 参数：
  - 列表加载完成后自动滚动到目标曲目（带 `onScrollToIndexFailed` 安全兜底，126 首长列表不报错不崩溃），且仅对单次 `focusId` 生效，不抢夺用户后续手动滚动；
  - 即使冷启动未播放（`audio.track === null`），`focusId` 对应曲目也会呈现克制的柔和选中高亮，方便用户一眼定位。
- E2 `MusicScreen`（我的歌单行 + 平台歌单入口提示）与 `PlatformPlaylistsScreen`（平台歌单卡片）为当前正在播放/活跃的歌单呈现克制的播放态视觉标记（不遮挡封面、浅/深主题清晰可辨）。

### F. 跨 Tab 保留当前歌单（`Shell.tsx`）
- F1 在 `/music/collection`、`/music/playlists`、`/music/downloads` 切到「圣经 / 首页 / 我的」后，再点击底栏或侧栏「聆听」，回到刚才停留的歌单/子页，不重置到 `/music` 根页。
- F2 已处于聆听子页（如 `/music/collection`）时，再次点击「聆听」Tab，返回 `/music` 聆听首页。
- F3 离开搜索页（`/music/search`）不将其记为持久化音乐停留页，避免切 Tab 后卡进搜索键盘态。

### G. 工程与真机验收
- G1 `npm run typecheck --workspace @selah/app`、`npm run lint --workspace @selah/app`、全部相关 Vitest 单测（含新增回归测试）、`npm run verify` 与 `npm run build:app` 全部通过。
- G2 按 `plan.md` §5 完成实机/Web 渲染与关键动线视觉与交互验收（含浅色橄榄主题与静夜深色主题）；若设备未连接则明确标注待真机验收，绝不冒充已通过。

## 档位
L

（依据：涉及 `AudioProvider` 全局状态流转、`app-store` 持久化数据结构扩展与兼容、跨 Tab 路由保持，以及 10+ 个音频/导航核心组件与单测联动改动，预计总改动接近或超过 500 行。）

## 额外排除（可选，传给评审脚本 --exclude，每行一个 glob）
.ai-runs/**
apps/app/assets/**
tools/assets/generate-hymn-artwork.mjs

## 评审约束（给 reviewer）
- 不评格式、命名风格、import 顺序（lint 已覆盖）；不提纯主观偏好。
- 只报 P0/P1，以及有把握且低风险的 P2；每席最多 8 条；只输出 JSON，不写总结和夸奖。
- 被脚本排除、不在 diff 中的文件（见提示词里的 Excluded 列表）不要评审，除非已纳入文件的问题依赖它们。
- 不建议超出 plan 范围的重构；wont-fix.md 里已拒绝的意见不要再提。
- 增量轮次：先逐条确认上一轮的问题是否已修复，再只看修复 diff 有没有引入新问题。
