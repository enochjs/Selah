# 实施方案：首页每日经文视觉、插图与播放重做

run-id：`20261204-daily-verse-visual-reset` · 档位：**L** · 目标与验收：同目录 `goal.md`

> 给 coder：先读 `goal.md`、仓库根 `AGENTS.md` 和 `apps/app/AGENTS.md`，再按 §7 的顺序做。审美是交付标准：每完成一步都要看实际渲染，不能只看单测。

---

## 0. 工作区隔离（第一步必须做，做完才能改代码）

当前 `main` 有 142 个未提交条目，其中大部分**和本需求无关**（english-lessons 删除、词典与发音、备份、离线下载、tools/content、README、app.json 版本号等）。Codex 的每日经文改动和这些混在一起，有的甚至在同一个文件里（比如 `AudioProvider.tsx`、`Shell.tsx`、`shared/ui.tsx`）。

### 0.1 禁止的操作
`git stash`、`git checkout -- …`、`git restore`、`git reset`、`git clean`、`git add`/`commit`（本轮不提交）、反向合并 `stage`，以及用格式化工具批量重写白名单外的文件。

### 0.2 建立基线快照（用临时 index，不碰工作区和真实 index）
```bash
cd /Users/fenghe/enochjs/selah
R=.ai-runs/20261204-daily-verse-visual-reset
snapshot() {   # 打印当前工作区（含未跟踪、遵守 .gitignore、不含 .ai-runs）的 tree id
  local idx; idx=$(mktemp -u /tmp/selah-idx.XXXXXX)
  GIT_INDEX_FILE=$idx git read-tree HEAD &&
  GIT_INDEX_FILE=$idx git add -A -- . ':(exclude).ai-runs' &&
  GIT_INDEX_FILE=$idx git write-tree
  rm -f "$idx"
}
BASE_TREE=$(snapshot)
BASE=$(git commit-tree "$BASE_TREE" -p HEAD -m "ai-runs baseline $R")
git update-ref refs/ai-runs/20261204-daily-verse-visual-reset/baseline "$BASE"
git status --porcelain > $R/baseline-status.txt
git diff --stat HEAD "$BASE" > $R/baseline-diffstat.txt
```
这个 ref 不是分支，只用来做比对和给 reviewer 当 diff 基准。

### 0.3 范围检查（每轮交付前跑，结果写进 prev-summary.md）
```bash
AFTER=$(snapshot)
git diff --name-only refs/ai-runs/20261204-daily-verse-visual-reset/baseline "$AFTER" > $R/changed.txt
# changed.txt 里每一行都必须匹配 §2 白名单；不匹配的列出来：
grep -vE -f $R/allowlist.regex $R/changed.txt || echo "SCOPE OK"
# 给 reviewer 的 diff：
git diff refs/ai-runs/20261204-daily-verse-visual-reset/baseline "$AFTER" > $R/review.diff
```
`allowlist.regex` 由 coder 按 §2 白名单写，每行一个正则。如果发现白名单外的文件变了（可能是别人在并行修改），**不要回滚**，写进 prev-summary.md 让 owner 处理。

---

## 1. 盘点 Codex 已有的改动：哪些复用、哪些重写、哪些删除

| 文件 | Codex 做了什么 | 处理 |
|---|---|---|
| `features/audio/scripture-playback.ts`（新增） | 经文区间解析、四种不可用原因及文案 | **复用**，按 §5 审计，只修有问题的地方 |
| `features/audio/useScripturePlayback.ts`（新增） | 卡片用的播放 hook | **复用**，修 §5 列出的问题 |
| `features/audio/AudioProvider.tsx` | `passageRepeat` 状态、passage 恢复、不自动接下一首 | **复用**。只能改和 `scripturePassage`/`passageRepeat` 相关的行；这个文件里还有别人的改动（`startPosition`、诗歌播放记录等），**一律不动** |
| `features/audio/range-playback.ts`、`modules/audio-ranges/**`、`domain/audio-session.ts`、`domain/playback.ts`、`domain/scripture-audio.ts` | 归属不明（可能是 Codex，也可能是别人） | **只读复用，不改**。如果 §5 审计发现 bug 出在这里，写进 prev-summary.md 交 owner 定 |
| `shared/Shell.tsx`、`shared/shell-actions-context.ts`、`features/home/FeaturedVerseCard.tsx` | 首页卡持有播放时隐藏右上角入口 | **复用，不改**（Shell.tsx 里也有别人的改动） |
| `features/daily-verse/DailyVerseCard.tsx` | 视觉、操作栏、图片区 | **视觉推倒重写**（§4）。保留：经文读取、收藏多 key 逻辑、跳原章、分享 payload、不可用提示的数据流 |
| `data/daily-verse-artwork.ts` | 按主题选图 + legacyIndex 保留旧日期偏移 | **重写选图逻辑**（§3.5），去掉 legacyIndex（这些图从未发布过，不需要兼容） |
| `data/daily-verse-artwork-assets.ts` | 43×2 个静态 import | **按新图库重新生成** |
| `assets/daily-artwork/**`（未跟踪） | 43 张图 + 43 张 backdrop + sources.json | **筛选删减、补字段**（§3） |
| `domain/daily-verse-sharing.ts` | 纸色常量、分享图上图下文布局、`dailyArtworkIndex` | **复用**。分享图固定用浅纸色，不跟随主题 |
| `features/daily-verse/DailyVerseShareArtwork.tsx`、`share-image.web.ts` | 分享图改用本地图 | **复用**；只在需要按 `focusY` 裁切时做小改 |
| `features/daily-verse/DailyVerseArchiveDialog.tsx` | 缩略图改用本地图 | **复用**；缩略图按 `focusY` 裁切 |
| `packages/content`：`daily-verse-pool.json`（artworkTheme 标注）、`daily-verses.cjs/.d.ts`（主题枚举）、`check-daily-verses.mjs`、`test/daily-verses.test.ts` | 给 388 条经文标注了 10 个主题 | **复用**。只在发现明显标错时改个别 `artworkTheme`，不改结构 |
| `test/daily-scripture-playback.test.ts`、`test/daily-verse-artwork.test.ts`（新增） | 播放和选图测试 | **复用并改写/补充**（§5、§3.6） |
| `test/home-layout.test.ts`、`test/daily-verse-sharing.test.ts` | 混有每日经文断言 | 只改和每日经文卡相关的用例 |
| `docs/screenshots/2026-12-04-daily-verse-*.png`（12 张，未跟踪） | Codex 被否决版本的验收截图 | **删除**，换成本轮真机截图 |

---

## 2. 改动白名单（只允许改这些）

```
apps/app/src/features/daily-verse/DailyVerseCard.tsx
apps/app/src/features/daily-verse/DailyVerseArchiveDialog.tsx
apps/app/src/features/daily-verse/DailyVerseShareArtwork.tsx
apps/app/src/features/daily-verse/share-image.web.ts
apps/app/src/data/daily-verse-artwork.ts
apps/app/src/data/daily-verse-artwork-assets.ts
apps/app/assets/daily-artwork/**            （删图、sources.json、新增 README.md）
apps/app/src/features/audio/useScripturePlayback.ts
apps/app/src/features/audio/scripture-playback.ts
apps/app/src/features/audio/AudioProvider.tsx   （仅限 passage 相关行，见 §1）
apps/app/src/shared/theme-palettes.ts           （新增 3 个色板 token，见 §4.6）
apps/app/src/domain/daily-verse-sharing.ts
packages/content/data/daily-verse-pool.json     （仅个别 artworkTheme 修正）
apps/app/test/daily-verse-artwork.test.ts
apps/app/test/daily-scripture-playback.test.ts
apps/app/test/daily-verse-card.test.ts          （新增）
apps/app/test/home-layout.test.ts               （仅每日经文相关用例）
apps/app/test/daily-verse-sharing.test.ts
docs/screenshots/2026-12-*-daily-verse-*.png
```
**明确不能改**：`shared/ui.tsx`（有别人的改动；要复用 `IconButton` 只能原样用，不够用就在卡片内部写一个本地小组件）、`Shell.tsx`、`HomeScreen.tsx`、`HomeCard.tsx`、`app.json`（版本号是别人改的，不要升）、所有 english-lessons、词典、备份、下载、tools 文件。

---

## 3. 插图体系

### 3.1 审美标准（写进 `apps/app/assets/daily-artwork/README.md`，之后加图都按这个来）
- **主题**：开阔、有呼吸感的自然风景；圣经地理意象（加利利湖、旷野、橄榄园、麦田、牧场、山路）；最多只用极少量克制的静物，本轮不用。
- **构图**：画面顶部约 35% 必须是平静的天空、水面、晨雾或很浅的远山，用来接纸色渐变；主体在中下部；地平线大致在 35%–60% 之间；不要大面积前景虚化，不要微距。
- **色调**：柔和、偏暖或中性、低饱和；不要高饱和的蓝天绿草，不要暗沉压抑的画面，不要明显的滤镜感。
- **禁止**：任何人物（面容、身形、剪影、手）、耶稣或圣徒画像、AI 宗教插画；十字架、鸽子、彩虹、圣经书本、蜡烛、咖啡、面包和陶器摆拍；室内暗景；人造设施很显眼的画面（大棚、电线、塑料护树管）。
- **技术**：主图 1080 宽、JPEG q≈82；backdrop 180×320，模糊程度和现在一致；在 sources.json 记录来源 URL、授权、原图和派生文件的 sha256。

### 3.2 建议保留的 24 张（缩略图见 `reference/artwork-pool-current-{1,2}.jpg`）
`10685969` 晨光草坡 · `27307156` 海岬青草坡 · `40752821` 晴空映湖 · `34566380` 晴日山径 · `36270903` 海上晨曦 · `33673332` 拂晓山影 · `33338108` 草地初花 · `6335653` 海边的粉色清晨 · `19808985` 绿坡上的羊群 · `32468377` 柔光与海岸 · `36718186` 春日花野 · `15666607` 海滩初晓 · `33924951` 加利利山湖 · `20172580` 加利利湖石岸 · `30187304` 旷野起伏的山岭 · `33847304` 内盖夫旷野 · `28450914` 橄榄园的缓坡 · `29749221` 安达卢西亚的晨雾 · `36944829` 雾里的橄榄树 · `32914656` 晨雾里的牧场 · `35046793` 薄雾山坡里的羊群 · `29184690` 晨雾里的河湾 · `32771514` 晚照下的麦田 · `13166995` 果园薄暮

`27307156`、`40752821`、`34566380` 饱和度偏高：允许在生成派生图时统一做轻度降饱和（≤15%）；做了要在 sources.json 里写明处理方式。

### 3.3 建议剔除的 19 张
| id | 原因 |
|---|---|
| 7501440 逆光嫩芽 | 用户点名：虚化、发闷的微距 |
| 33211927 草地里的新芽 | 微距，前景虚化，顶部发暗 |
| 32329364 阳光下的橄榄枝 | 微距，顶部是枝叶不是天空 |
| 11897299 晨光野花 | 下部可见区域全是虚化的前景花 |
| 37666344 金色麦穗 | 近景麦秆杂乱，顶部没有留白 |
| 17437556 田野上的彩虹 | 彩虹符号，天空偏灰 |
| 12011993 约旦山间水湾 | 顶部是土黄色山体，接不上渐变 |
| 30239094 秋日葡萄园 | 塑料护树管很显眼，画面杂乱 |
| 32408793 古墙间的石径 | 暗、压抑、构图憋屈 |
| 37536652 陶壶与面包 | 灰底摆拍静物 |
| 12812921 木桌上的饼与杯 | 暗色木桌摆拍 |
| 29547881 窗边的书与烛 | 书本、蜡烛，杂乱摆拍 |
| 7445000 织物上的一盏烛 | 床品生活摆拍 |
| 4790471 窗台烛光 | 室内暗景，顶部深褐 |
| 15597876 窗格的光影 | 室内暗景 |
| 32203387 旧窗漏进晨光 | 室内灰墙，和纸色渐变混成一片发脏 |
| 31561191 晴空下的葡萄园（待定） | 行距拥挤、虚化；owner 不留就删 |
| 2102619 加利利湖畔田野（待定） | 下部大棚格子显眼；owner 不留就删 |
| 14095265 隐基底山谷（待定） | 右侧深色岩壁压迫；owner 不留就删 |

剔除的主图和 backdrop 都从磁盘删除（这些文件是未跟踪的，删了没法从 git 恢复；来源 URL 留在本表和 git 历史之外的 `reference/` 缩略图里，需要时可以重新下载）。

### 3.4 重新打主题标签，加 `focusY`、`width`、`height`
现在的覆盖：经文侧「恩典」101 条、「同在」69 条，但保留下来的图里「恩典」只有 2 张。按画面重新打标签（每张 2–4 个主题），满足 goal B3：每个主题 ≥4 张，恩典、同在 ≥6 张。参考：
- 恩典 ← 晨光草坡、春日花野、草地初花、晚照下的麦田、加利利湖石岸、橄榄园的缓坡
- 同在 ← 加利利山湖、晴日山径、绿坡上的羊群、雾里的橄榄树、内盖夫旷野、拂晓山影
- 光 ← 晨光草坡、海上晨曦、晨雾里的河湾、海滩初晓
- 新生 ← 草地初花、春日花野、晨雾里的河湾、果园薄暮
- 话语 ← 旷野起伏的山岭、内盖夫旷野、晴日山径、安达卢西亚的晨雾

每条加 `focusY`（0 是顶对齐，1 是底对齐；默认 0.5，按画面逐张调）以及原图的 `width`/`height`。如果重新打标签后仍有主题不到 4 张，**先停下问 owner**，不要自己去下载新图。

### 3.5 选图逻辑（重写 `data/daily-verse-artwork.ts`）
- Artwork 结构：`{ id, title, image, backdrop, themes, focusY, width, height }`。
- `selectSchedule(catalog)`：取已审核的条目，按日期升序；对每一天：主题 = `themeByReference(reference)`；候选 = 这个主题的图（没有主题时用全部图）；从 `dailyArtworkIndex(date, 候选数)` 开始找第一张最近 6 天没用过的；主题内全用过了，就到全图库里用同样规则找。结果只取决于日期和排期，和条目在数组里的顺序无关。
- 对外接口保留 `dailyVerseArtworkSelection(date, catalog?)`、`dailyVerseArtwork(date, artworkId?)`、`dailyVerseBackdrop(date, artworkId?)`；删掉和 `dailyVerseArtwork` 完全一样的 `dailyVerseHomeArtwork`（先 grep 用到它的地方并一起改掉）。
- 分享 payload 带 `artworkId`。旧 payload 里的 id 如果已经被删，就退回按日期选，不能报错。

### 3.6 测试（`test/daily-verse-artwork.test.ts`）
1. sources.json、assets 模块、磁盘文件一一对应；每个 `focusY` 都在 [0,1] 内。
2. 禁用清单：`good-shepherd`、`galilee-breakfast`、`7501440` 以及 §3.3 里的所有 id 都不存在；sources.json 的 title 和 source 里不能出现 `jesus|christ|cross|dove|rainbow|candle|coffee|bible|person|people|man|woman|portrait|face`。
3. 主题覆盖满足 B3。
4. 全部 bundled 排期中任意连续 7 天不重复；以西结书 36:26（2026-12-04）选到「新生」；顺序打乱后结果不变。
5. payload 里是已删除的 id 时会回退，不抛错。

---

## 4. 卡片视觉规范（`DailyVerseCard.tsx` 重写）

### 4.1 结构（手机）
```
┌ Card：圆角 20，底色 dailyPaper，1px c.border 描边（和 HomeCard 同一家族）
│ 内容区：左右 20、上 18、下 0
│  ├ 顶栏：［每日经文］眉标（Eyebrow，c.primary，和「继续阅读」一样）……［2026年12月4日 ›］
│  │        日期用 caption、c.textMuted；可以点，打开往日经文；用 marginVertical:-12 补足 44dp 点击区但不增加行高
│  ├ 主读经文（上边距 14）
│  ├ 对照经文（上边距 10）
│  ├ 操作栏（上边距 10，minHeight 44）
│  │    左：出处 ›（label 13，dailyMutedInk，numberOfLines 1，flexShrink 1）
│  │    右：[播放/暂停][单节循环][分享][收藏]，每个 44×44，图标组 marginRight:-12
│  └ 不可用说明（可选一行，caption，dailyMutedInk）
└ 图片横幅（上边距 4，横向铺满卡片，顶部是渐变，底部被卡片圆角裁切）
```
- 顶栏和操作栏都**不放实心圆、不放色块**。
- 宽屏（≥760）：内容区左右 28、上 24；主读经文最大宽度约 640；操作栏仍然是左出处、右图标组。
- 卡片在往日经文弹窗里复用时，不传 `onArchive`，日期就是纯文字，不带 `›`。

### 4.2 字体与层级
| 元素 | 主读中文 | 主读英文 |
|---|---|---|
| 主读经文 | `fonts.scriptureZh` 20 / 行高 32（≤360dp 用 19/30），dailyInk | 沿用阅读页英文经文字体，20 / 30，dailyInk |
| 对照经文 | 英文衬线 15 / 23，dailyMutedInk | `fonts.regular` 15 / 24，dailyMutedInk |
- 不设固定宽度，也不设 `maxWidth`，避免中文提前换行。中文用 `textBreakStrategy="simple"`；iOS 加 `lineBreakStrategyIOS="standard"`，coder 按 RN 0.88 文档确认这个属性还在。
- 所有字号都跟随 fontScale，不要关掉 `allowFontScaling`。

### 4.3 图片横幅
- 高度（W 是卡片宽度）按英文正文长度（`passage.en.length`）分档：

| 档 | 英文长度 | 手机高度 | 412dp 时 | 360dp 时 |
|---|---|---|---|---|
| 短 | ≤120 | clamp(0.48W, 140, 196) | ≈179 | ≈154 |
| 中 | 121–180 | clamp(0.40W, 124, 168) | ≈149 | ≈128 |
| 长 | >180 | clamp(0.32W, 108, 140) | ≈119 | ≈108 |
| 宽屏 | 任意 | clamp(0.36W, 180, 260) | — | — |

  这是起始值；coder 可以在真机上按 ±12dp 微调，但必须满足 goal A6。把这个规则写成可以单测的纯函数（`dailyBannerHeight(width, enLength, mobile)`）。
- 裁切：容器 `overflow:hidden`，高度 H；里面的 Image 绝对定位，宽 100%，高 = W × height/width，`top = -(imgH - H) × focusY`。容器宽度用 onLayout 取，首帧先按窗口宽度估算，避免跳动。
- 渐变：只盖横幅顶部 45%，从上到下是 dailyPaper 的不透明度 `[1, .9, .62, .28, .08, 0]`，位置 `[0, .18, .42, .66, .86, 1]`。起点颜色必须和卡片底色是同一个值，不能出现分界线。
- 允许在整张图上叠一层 dailyPaper 0–8% 的薄纱来统一色调，真机上调，默认 4%。
- `fadeDuration={0}`；图片加载失败时显示纯纸色加渐变，不要出现破图图标或灰块。

### 4.4 操作按钮的状态
| 状态 | 外观 |
|---|---|
| 默认 | 线性图标 20dp，strokeWidth 1.7，dailyInk，无底色 |
| 按下 / 悬停 | 36dp 圆形 primarySoft 底，或不透明度 0.65 |
| 正在播放 | 图标换成 Pause（线性），c.primary；36dp 圆形 primarySoft 底 |
| 循环已开 | Repeat1，c.primary；36dp 圆形 primarySoft 底；无障碍 role=switch，checked |
| 已收藏 | Bookmark 填充 c.primary；无底色（避免同时出现三个浅底圈） |
| 不可用 | 播放和循环不透明度 0.38；仍然可以点，点了显示说明，不会播放 |
- 4 个图标视觉尺寸一致；播放键不能比其他图标大，也不能有实心圆。
- 无障碍文案沿用 Codex 现有的双语 label 和 hint。

### 4.5 「往日经文」入口
默认（推荐）：日期本身就是按钮，`2026年12月4日 ›`；无障碍 label 为“往日经文，当前 2026年12月4日”。
备选方案在 §11 问 owner；owner 选了别的就照那个做，其他规范不变。

### 4.6 色板 token（`theme-palettes.ts`）
在每个主题里新增 `dailyPaper`、`dailyInk`、`dailyMutedInk`（`ThemeColors` 类型由 olive 的 key 推出来，4 个主题都必须加，TS 会强制）：
- olive：`#FDFBF4` / `#23352B` / `#4A5E4F`（沿用 Codex 现有的纸色）
- mist、redemption：在各自 surface 的基础上取一个略暖的纸色，墨色取该主题的 readingInk 一系
- night：深色纸（参考 `#1B2228`），墨色 `#E8ECE6`，次级墨色要保证对比度 ≥4.5:1
- 分享图不受影响，继续用 `daily-verse-sharing.ts` 里固定的浅纸色常量
- 如果 owner 在 §11 选“固定纸色”，就不加 token，卡片直接用 `sharePaper` 那组常量

---

## 5. 播放与单节循环：审计与收尾

先把下面每一项写成测试（放在 `test/daily-scripture-playback.test.ts`，沿用现有 mock 方式）。**测试已经通过的，不改实现**；不通过的，按标注的位置修。

| # | 检查 | 预期 | 失败时修哪里 |
|---|---|---|---|
| P1 | 卡片和 hook 取主读语言的方式一致（卡片用 `primaryLocale ?? locale`，hook 只用 `primaryLocale`） | 两边一致；`primaryLocale` 如果是必填类型，就去掉卡片里的 `?? locale` | useScripturePlayback / Card |
| P2 | 单节：点播放 → `playQueue` 收到的是区间 track（start/end 来自章节录音） | ✓ | scripture-playback.ts |
| P3 | 多节（构造 `endVerse = verse + 2`）：依次播 1→2→3，最后一节结束后停止，不接下一章 | ✓ | AudioProvider passage 分支 |
| P4 | 先打开循环再点播放 → 开始时就在单节循环 | ✓ | AudioProvider `preferredRepeat` |
| P5 | 播放中切换循环 → 进度和暂停状态保留，调用的是 `session.configure` 而不是重新 `playQueue` | ✓ | AudioProvider `setPassageRepeat` |
| P6 | 在首页播过、开过循环后，到阅读页点播放 → 用阅读页保存的朗读方式，`scriptureRepeatMode` 没被改写 | ✓ | AudioProvider |
| P7 | 缺录、待复核、未对齐、没配资源地址 → `unavailableReason` 有值，`toggle` 不调 `playQueue`，已经在播的内容不受影响 | ✓ | scripture-playback.ts |
| P8 | 正在播中文这段时把主读语言切成英文 → 卡片显示未播放，旧音频暂停（goal C6） | 先查 AudioProvider 现有的语言切换逻辑是否已经覆盖；没覆盖才修 | AudioProvider passage 分支 |
| P9 | 卡片卸载或离开首页 → `setHomeScriptureControlsActive(false)` 被调用 | ✓ | Card |
| P10 | 往日经文弹窗里的卡片可以播放，但不上报首页持有状态；弹窗打开时页面上没有第二套可见主控 | 真机确认 | Card props |

每一节的边界都以章节录音的起止时间为准，不允许为了凑多节连续播放去改 `range-playback.ts` 或原生模块（那些不在白名单里）。如果 P3 真机上能听到节与节之间有明显停顿，先记下来交给 owner 定，不在本轮扩大范围。

---

## 6. 视觉验收检查表与真机步骤

### 6.1 设备准备（Android，序列号 `224066a3`）
- 当前设备是**用户自己设置的覆盖**：`wm size 1080x2376`、`wm density 480`（=360dp 宽）、`font_scale 1.0`。**测完必须恢复成这三个原值，不能用 `reset`。**
- 412dp：`adb -s 224066a3 shell wm density 420`；恢复：`wm density 480`。
- 字号：`adb -s 224066a3 shell settings put system font_scale 1.3`（或 1.5）；恢复：`… font_scale 1.0`。
- 截图：`adb -s 224066a3 exec-out screencap -p > $R/evidence/<名字>.png`。
- 打包和安装严格按 `docs/native-device-build.md` 的 Android Release 一节：签名和版本回读、`install -r`、禁止卸载或清数据。`app.json` 的版本号不要动；如果设备上的版本比新包高、装不上，就停下报告。
- **不要改手机的系统日期。** 长经文、长出处的情况用往日经文弹窗查看，再加上截图测量来判断。

### 6.2 检查表（每项都要有截图，结果写进 `$R/evidence/checklist.md`，标 ✅/❌/待验收）
| ID | 场景 | 检查点 | 截图 |
|---|---|---|---|
| V1 | 360dp，fontScale 1.0，首页首屏 | 顶栏只有眉标和日期；4 个图标大小一致、没有实心圆；操作栏背后是纯纸色；渐变没有分界线；「继续阅读」标题加 ≥1 行预览可见；两张卡的眉标左边缘对齐 | `v1-home-360.png` |
| V2 | 412dp，fontScale 1.0 | 和 V1 相同，中文没有提前换行 | `v2-home-412.png` |
| V3 | 主读英文（设置里切换） | 英文在上、中文在下，层级清楚；图标组不挤 | `v3-home-en.png` |
| V4 | 播放中 | 只有播放键变成浅底 Pause，其他图标不动；页面没有第二套主控；Shell 右上角没有“正在播放”入口 | `v4-playing.png` |
| V5 | 循环开 + 播放中 | 两个浅底圈不显得拥挤；一节读完回到本节开头（录屏或听感，写进检查表） | `v5-loop.png` |
| V6 | 离开首页去「我的」 | 右上角出现正在播放入口，显示以西结书 36:26，可以暂停和续播 | `v6-elsewhere.png` |
| V7 | 不可用（缺录或无法定位的经节，用往日经文或切语言制造） | 图标是禁用态；点击后出现一行说明；不会开始播放 | `v7-unavailable.png` |
| V8 | 往日经文弹窗：2026-12-25 帖撒罗尼迦后书 3:16 | 出处单独一行、图标右对齐；没有截断 | `v8-long-ref.png` |
| V9 | 往日经文弹窗：2026-11-24 约书亚记 24:15 / 2026-12-01 帖前 5:17 | 长经文用短横幅，短经文用高横幅，留白都不空不挤；测量后能推算出首页首屏仍露出「继续阅读」标题 | `v9-longest.png`、`v9-shortest.png` |
| V10 | fontScale 1.3、1.5（360dp） | 不截断、不重叠，点击区足够 | `v10-font13.png`、`v10-font15.png` |
| V11 | 静夜主题 | 卡片底色、渐变终点和图片过渡干净；文字对比度够 | `v11-night.png` |
| V12 | 分享：方图和竖图 | 和首页同一张图；文字在纸色区，图在下方，过渡自然 | `v12-share-square.png`、`v12-share-portrait.png` |
| V13 | 连续 7 天的图（往日经文横向翻看） | 不重复，整体色调一致，没有一张“出戏” | `v13-week.png`（拼图） |
| V14 | 宽屏（`npm run web`，浏览器 1280 宽） | 双栏协调，横幅不细长也不巨大 | `v14-desktop.png` |

最后把 V1 和 `reference/codex-rejected.jpg`、`reference/before-good-shepherd.jpg` 并排拼成一张 `compare.png`，交 owner 做最终审美确认。

---

## 7. 实施顺序

1. **§0 隔离**：建基线 ref，写 `allowlist.regex`，跑一次范围检查确认 `SCOPE OK`。
2. **§3 图库**：删掉 §3.3 的图（owner 确认 3 张待定之后）→ 重打标签，加 `focusY`、`width`、`height` → 写 README → 重新生成 `daily-verse-artwork-assets.ts` → 重写选图逻辑 → 写 §3.6 测试。用 `montage` 生成保留图的缩略图拼图 `$R/evidence/artwork-pool-final.jpg`。
3. **§4.6 色板 token**（按 owner 选择）。
4. **§4 卡片重写**：先只做静态布局，在 360 和 412dp 截图自查一轮，然后再接播放状态。
5. **§5 播放审计**：写测试 → 只修不通过的项。
6. 往日经文缩略图和分享图按 `focusY` 裁切。
7. 删除 Codex 的 12 张旧截图。
8. 跑 `npm run verify` 和 `npm run build:app`，再打包、真机安装，按 §6 逐项截图，恢复设备设置。
9. 跑 §0.3 范围检查，写 prev-summary.md（改了什么、跑了哪些命令和结果、检查表里还没完成的项），然后交给 reviewer。reviewer 的 diff 基准用 `refs/ai-runs/20261204-daily-verse-visual-reset/baseline`。

---

## 8. 影响面与风险

| 风险 | 应对 |
|---|---|
| 误改别人未提交的改动 | §0 基线 + 白名单 + 每轮范围检查；禁止 stash/checkout/reset |
| `AudioProvider.tsx` 里混着别人的改动，改 passage 分支时容易碰到 | 只按行改 passage 相关逻辑；reviewer 对照基线 diff，确认非 passage 的 hunk 没变化 |
| 删掉的图是未跟踪文件，删了不能 git 恢复 | `reference/` 里有缩略图，§3.3 有 id 和来源；需要恢复时从 Pexels 重新下载 |
| 新加色板 token 会影响 4 个主题 | 只新增 key，不改已有 key；静夜主题必须截图验收 |
| 图片高度分档后，首屏露出取决于经文长度 | 纯函数加单测；真机用 360 和 412dp 两种宽度验证；最长经文按截图测量推算 |
| 远端排期新增条目会让后面日期的选图跟着变 | 可以接受：分享 payload 带 `artworkId`；在 README 里写明 |
| 服务端排期里仍然有旧的 AI 耶稣图（`imageId`），App 还在预取 | 首页、往日、分享都已经不显示服务端图片了；停止预取和服务器清理不在本轮（见 §9） |
| 真机上版本号或签名不匹配，装不上 | 按文档停下报告，不升版本、不卸载 |

---

## 9. 本轮不做

- 不改服务端、管理后台和服务端排期里的图片（包括清理线上的 AI 耶稣图）；不改 `daily-verse-catalog.ts` 预取远端图片的逻辑。这两件事建议 owner 另开一项。
- 不下载新图（除非 owner 在 §11 同意）。
- 不改阅读页、聆听页、迷你播放器、Shell 和 HomeScreen 的布局。
- 不改 `range-playback.ts`、原生 audio-ranges 模块、`domain/audio-session.ts`。
- 不升版本号、不发布、不提交 git。
- 不碰工作区里任何与本需求无关的未提交改动。

---

## 10. 验证命令

```bash
cd /Users/fenghe/enochjs/selah   # Node 22.13+
npm run typecheck --workspace @selah/app
npm run lint --workspace @selah/app
npx --workspace @selah/app vitest run test/daily-verse-artwork.test.ts test/daily-scripture-playback.test.ts test/daily-verse-card.test.ts test/home-layout.test.ts test/daily-verse-sharing.test.ts test/daily-verse-share-web.test.ts test/range-playback.test.ts
npm run check:content
npm run verify          # 全量，必须全部通过
npm run build:app       # 涉及资源和打包，必须跑
# 真机：docs/native-device-build.md → Android Release APK，然后按 §6
```
如果 `npm run verify` 失败的原因在白名单外（别人的改动导致），把失败的用例和原因写进 prev-summary.md，交 owner 判断；**不要去修白名单外的文件**。

---

## 11. 需要 owner 确认的问题（确认后再交给 coder）

1. **往日经文入口**：(推荐) 日期本身可以点，「2026年12月4日 ›」；/ 操作栏加第 5 个图标（360dp 会更挤，出处更容易被挤到单独一行）；/ 在图片横幅右下角放一个半透明的小文字链接「往日 ›」。
2. **静夜主题下的卡片**：(推荐) 跟随主题，新增 daily paper 色板；/ 所有主题都固定用浅纸色（和分享图一致，但夜间会很亮）。
3. **图库**：§3.2 保留 24 张、§3.3 剔除 19 张，可以吗？3 张“待定”（葡萄园、加利利湖畔大棚、隐基底山谷）删不删？(推荐) 全删。
4. **补新图**：(推荐) 本轮不下载新图，只靠重新打标签补足主题覆盖；/ 允许 coder 按 §3.1 标准从 Pexels 补最多 6 张，但需要先交缩略图拼图给 owner 过目后才能入库。
