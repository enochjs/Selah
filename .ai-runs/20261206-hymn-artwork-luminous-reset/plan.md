# 实施方案：诗歌封面、平台歌单封面与唱片样式视觉重构

run-id：`20261206-hymn-artwork-luminous-reset` · 档位：**L** · 目标与验收：同目录 `goal.md`

> 给 coder：先读 `goal.md`、仓库根 `AGENTS.md` 与 `apps/app/AGENTS.md`。本任务的核心交付标准是**“好看、明亮、积极向上、耐看且统一”**——严禁交付粗糙扁平的程序员 SVG 或过曝惨白的色块。生成素材后务必先看大图与 36dp/48dp 实尺拼图，多轮打磨光晕层次、色彩饱和度与线稿细腻度，确认高级耐看后再装机验收。**本轮先不交 reviewer，做完直接把对比图、拼图与检查表交 owner 看效果。**

---

## 0. 工作区保护

当前 `main` 工作区很干净，仅 `docs/deployment.md` 有未提交改动。
- **严禁触碰** `docs/deployment.md`、`apps/app/assets/daily-artwork/**`、`apps/app/app.json`（不升版本号）。
- **严禁执行** `git stash`、`git reset`、`git clean`、`git commit`、`git push` 或反向合并 `stage`。

---

## 1. 改动文件清单（白名单）

| 文件 | 改动内容与原因 |
|---|---|
| `tools/assets/generate-hymn-artwork.mjs`（新增） | 基于仓库已有 `sharp`，确定性生成 12 张 1:1 诗歌封面、8 张 1.55:1 歌单封面、3 张兜底图 + 亮度/暗像素自检 + 多尺寸预览拼图 |
| `apps/app/assets/hymn-artwork/*.jpg`（新增 12 张） | 12 张 640×640 晨曦水彩光晕 × 极简自然意象封面 |
| `apps/app/assets/hymn-artwork/README.md`（新增） | 记录设计规范、色板、意象对照与重新生成命令 |
| `apps/app/assets/playlist-covers/*.jpg`（替换 8 张） | 保持原 8 个文件名不变，替换为同系列 930×600（1.55:1）横版清亮封面 |
| `apps/app/assets/images/{morning,mountains,quiet-lake}.jpg`（替换 3 张） | 替换为同系列 900×600 清亮兜底图（不再是阴沉山谷与暗木屋） |
| `apps/app/src/data/hymn-artwork.ts` | 改为仅导入 `assets/hymn-artwork/*.jpg`（12 张），与每日经文图库和歌单图彻底解耦 |
| `apps/app/src/data/hymn-cover-assignments.json` | 将全部 126 首公开诗歌按歌名/主题/歌单重新映射到 12 张新封面 ID |
| `apps/app/src/features/audio/RecordArtwork.tsx` | 去掉 `c.text` 深黑外框与粗黑中心孔，改为轻盈 `c.surface` + `c.border` 细边与 6dp 浅框中心孔 |
| `apps/app/src/features/audio/HymnNowPlaying.tsx` | 有歌词模式顶部缩略图 `42×48` → `44×44`（1:1 正方形）；顶部小图与 220dp 大封面均补 1px `c.border` 细描边 |
| `apps/app/src/features/audio/LastHymnCard.tsx` | 48×48dp 封面补 `borderWidth: 1, borderColor: c.border` 细描边，防止浅金/浅米边缘与白卡融糊 |
| `apps/app/src/features/home/HomeHighlights.tsx` | 首页「此刻的赞美」52×52dp 封面补 `borderWidth: 1, borderColor: c.border` 细描边 |
| `apps/app/test/curated-hymn-cover.test.ts` | 同步更新为校验新 12 张独立封面、126 首全覆盖、分布均衡、不引用每日经文图库或旧暗沉图 |
| `apps/app/test/record-artwork.test.ts` | 补充校验去黑框后浅边样式与既有旋转/暂停/reducedMotion 行为无回归 |
| `AGENTS.md` | 更新第 17–18 条诗歌配图规则，指向新的 `apps/app/assets/hymn-artwork/` 12 张清亮主题封面 |

---

## 2. 核心美术设计规范（`tools/assets/generate-hymn-artwork.mjs`）

### 2.1 四层质感配方（绝不做廉价平涂渐变）
每张封面由 SVG 渲染后经 `sharp` 导出，必须包含以下 4 层：
1. **暖雅底光层**：从柔暖高光到明快中调的柔和基调（避免冷灰、暗褐、荧光刺眼）。
2. **多层水彩光晕层（2–4 个错落径向/椭圆色团 + `<feGaussianBlur>` 高斯柔化）**：
   - 模拟清晨阳光在水彩纸上晕开的自然通透感；
   - 中心偏上方留一团暖白/淡金高光（`#FFFDF6` 40–60% 不透明度），让整张图自带“向上的光感”，缩到 36dp 像一颗温润发亮的小宝石。
3. **微妙水彩纸肌理层**：
   - 使用细腻高频 `<feTurbulence type="fractalNoise">` 叠加以 3–4% 极低不透明度（`soft-light` / `overlay`），赋予画纸温度与手绘呼吸感，消除数码塑料感。
4. **极克制自然意象细线层（高明度 `#FFFDF8` 85–92% + 极淡同色系柔影 12–18%）**：
   - 线宽在 640px 画布上控制在 `8–12px`（对应 48dp 下约 0.7–0.9dp，36dp 下约 0.5–0.7dp，确保小尺寸清晰不糊成一条白块、大尺寸优雅利落）；
   - 主意象严格收在中心 **52–60% 安全圆**内，边缘留足呼吸感，适配 1:1 圆角方卡、36dp 圆形唱片（且中心 6dp 孔不压坏关键交点）以及 1.55:1 歌单横卡；
   - **向心/对称/轻盈上升构图**：避免贯穿左右的深色地平线，确保在 `RecordArtwork` 缓慢旋转时视觉和谐灵动、绝不出现“天地倒挂”。

### 2.2 12 张诗歌主题封面色板与意象表（`apps/app/assets/hymn-artwork/`）

| ID | 中文名 | 色板基调（高光 → 中调 → 边晕） | 自然意象（极简细线 / 半透明剪影） | 适用诗歌主题 |
|---|---|---|---|---|
| `morning-star` | 晨星破晓 | `#FFFDF5` → `#FCE4A6` → `#E8B56E`（暖金晨曦） | 八芒柔亮晨星 + 外圈微光星晕 | 《主如明亮晨星》、盼望、破晓、黎明 |
| `sunrise-praise` | 朝霞颂赞 | `#FFF6EA` → `#FAC8AC` → `#E39A80`（杏桃朝霞） | 柔和初升旭日 + 7 道对称上升晨光射线 | 赞美、哈利路亚、欢庆、颂扬 |
| `spring-sprout` | 春芽新生 | `#F2F8EA` → `#C8E0AE` → `#8CB374`（嫩橄榄春绿） | 舒展对称双叶新芽（呼应 Selah 品牌小芽） | 新生、更新、陶造、生命力 |
| `still-waters` | 静水安息 | `#F3F9FC` → `#BDE0EE` → `#7EB4CA`（澄澈天青） | 轻柔同心水波涟漪 + 顶部一点晨光倒影 | 《安静》、安慰、安息、内在平静 |
| `golden-wheat` | 恩典麦浪 | `#FEF9EC` → `#F4DC9A` → `#D9B266`（暖麦金） | 两支轻盈交叉/向上舒展的饱满麦穗 | 感恩、恩典、丰盛、供应 |
| `olive-peace` | 橄榄平安 | `#F1F6EE` → `#C6DAC0` → `#89AE86`（鼠尾草暖绿） | 环形/弧形舒展的简约橄榄枝叶 | 平安、稳妥、饶恕、和睦 |
| `morning-light` | 圣光引领 | `#F8FBFD` → `#D4E8F5` + `#FCE7B8`（晴空暖金） | 柔亮光晕中心向外散开的 6 道柔光束 | 圣灵运行、眼光、真理、开启引领 |
| `mountain-hope` | 仰望晴山 | `#F5F8FC` → `#C7DDF0` + `#F7D9B4`（晴蓝暖杏） | 两层柔和圆润的浅色远山弧线 + 山巅晨光 | 仰望、坚固磐石、力量、得胜 |
| `meadow-breeze` | 青草溪畔 | `#F4FAEC` → `#D4E8B6` + `#F9E8AC`（阳光春草） | 三道轻盈随风扬起的草叶弧线 + 阳光圆晕 | 牧养、青草地、喜乐、信赖 |
| `warm-grace` | 暖霞救恩 | `#FFF5F0` → `#F6C5B8` + `#FBE3B5`（柔珊瑚金霞） | 温暖同心柔光环 + 极克制十字星芒光辉（**用光感代替沉重暗木十字架**） | 救恩、宝血、舍己、深爱 |
| `clear-path` | 光明同行 | `#FCF7EC` → `#EED9AF` + `#CBE0BA`（暖沙嫩绿） | 向上蜿蜒舒展的光明小径与尽头晨光 | 跟随、委身、人生路、使命前行 |
| `gentle-bloom` | 向阳花开 | `#FFF6F5` → `#F7D1CF` + `#FBE4B4`（柔粉杏花） | 中心舒展的 6 瓣简约花朵线稿（向心对称，旋转极美） | 祝福、同行、慈爱、团契、亲密 |

### 2.3 8 张平台歌单横版封面（`apps/app/assets/playlist-covers/*.jpg`，930×600）
使用同一套脚本与视觉语言，横版构图（1.55:1），意象略微舒展并保持在中央安全区，替换现有 8 张旧 AI 暗沉图：
- `praise-and-worship.jpg` ← `sunrise-praise`（朝霞颂赞横版）
- `quiet-prayer.jpg` ← `still-waters`（静水微光横版）
- `peace-and-hope.jpg` ← `morning-star`（晨星破晓横版）
- `grace-and-gratitude.jpg` ← `golden-wheat`（恩典麦浪横版）
- `cross-and-salvation.jpg` ← `warm-grace`（暖霞救恩横版）
- `surrender-and-discipleship.jpg` ← `clear-path`（光明同行横版）
- `blessings-and-fellowship.jpg` ← `gentle-bloom`（向阳祝福横版）
- `special-recordings.jpg` ← `morning-light`（清音晨光横版：叠加极简 3 道柔和声波弧线）

### 2.4 3 张默认兜底图（`apps/app/assets/images/*.jpg`，900×600）
替换阴沉山谷与暗湖，确保所有未映射新歌、本地录音、内置示例诗歌（`amazing-grace`、`be-thou-my-vision`、`doxology`）及经文音频锁屏封面都同样清亮温暖：
- `morning.jpg` ← `morning-star` 900×600 变体
- `mountains.jpg` ← `mountain-hope` 900×600 变体
- `quiet-lake.jpg` ← `still-waters` 900×600 变体

### 2.5 脚本内建自动明度校验（防灰暗回归）
`generate-hymn-artwork.mjs` 在写出全部 23 张图后，使用 `sharp(...).raw()` 计算每张图的感知亮度（`0.299R + 0.587G + 0.114B`）：
- 断言每张图均值 ∈ `[178, 236]`；
- 断言亮度 `< 60` 的暗像素占比 `=== 0%`；
- 断言亮度 `> 252` 的死白像素占比 `< 35%`（防止惨白过曝丢失层次）；
- 不满足则脚本报错退出，倒逼调优色板与光晕参数。

---

## 3. 126 首诗歌重新映射方案

- 数据源：使用本目录 `reference/live-hymns-snapshot.json` 与 `reference/live-playlists-snapshot.json`（包含全部 126 首公开诗歌的 ID、中英文名、副标题、歌词与所属歌单，与现有 `hymn-cover-assignments.json` 的 126 个键完全一致）。
- 映射优先级：
  1. **显式名曲与强意象关键词优先**：
     - 含「晨星 / 黎明 / 破晓 / 曙光 / 盼望」→ `morning-star`（确保《主如明亮晨星》`hymn-462f159d-1257-4062-aba5-52f84a03b494` 必为 `morning-star`）；
     - 含「安静 / 平静 / 静水 / 安息 / 安慰」→ `still-waters` 或 `olive-peace`（《安静》两版 `hymn-89db1e5d-...` 与 `hymn-bbab912b-...` 分别映射到 `still-waters` 与 `olive-peace`，保留原单测意图）；
     - 含「赞美 / 哈利路亚 / 颂扬 / 欢呼 / 10000 Reasons」→ `sunrise-praise`；
     - 含「恩典 / 感恩 / 丰盛 / 供应 / 谢恩」→ `golden-wheat`；
     - 含「十架 / 宝血 / 救恩 / 担当 / 钉痕 / 舍己」→ `warm-grace`；
     - 含「陶造 / 更新 / 新造 / 生命 / 新生 / 春」→ `spring-sprout`；
     - 含「圣灵 / 光 / 眼光 / 真理 / 照亮」→ `morning-light`；
     - 含「山 / 磐石 / 力量 / 得胜 / 旌旗 / 飞翔」→ `mountain-hope`；
     - 含「青草 / 牧 / 溪水 / 喜乐 / 相信」→ `meadow-breeze`；
     - 含「路 / 跟随 / 委身 / 献上 / 顺服 / 差遣」→ `clear-path`；
     - 含「赐福 / 祝福 / 朋友 / 爱 / 同行 / 家庭」→ `gentle-bloom`；
  2. **按所属平台歌单兜底并做同类轮换**：同一歌单内多首歌曲在 2–3 个最契合的主题封面间均匀轮换，避免列表页连续多首撞图；
  3. **均衡校验**：12 张封面每张分配数控制在 **6–16 首**，无冷门封面，无单图垄断。

---

## 4. 控件层提亮细节

1. **`apps/app/src/features/audio/RecordArtwork.tsx`**：
   - 外圆容器：`backgroundColor: c.surface`、`borderWidth: 1`、`borderColor: c.border`、`padding: ringWidth`（保留 `ringWidth = 3` 默认值，PlayerBar 紧凑态传 `ringWidth={1}` 时依然精致）；
   - 中心孔：`width: 6, height: 6, borderRadius: 3, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border`；
   - 不改旋转动画、无障碍属性、props 签名。
2. **`apps/app/src/features/audio/HymnNowPlaying.tsx`**：
   - 第 78 行歌词模式顶部缩略图：`style={{ width: 44, height: 44, borderRadius: 10, borderWidth: 1, borderColor: c.border }}`；
   - 第 142 行无歌词大封面：增加 `borderWidth: 1, borderColor: c.border`。
3. **`apps/app/src/features/audio/LastHymnCard.tsx`**：
   - 第 167 行 48×48dp 封面：增加 `borderWidth: 1, borderColor: c.border`。
4. **`apps/app/src/features/home/HomeHighlights.tsx`**：
   - 第 61 行 52×52dp 封面：增加 `borderWidth: 1, borderColor: c.border`。

---

## 5. 测试更新

1. **`apps/app/test/curated-hymn-cover.test.ts`**：
   - `morningStarCover` 改从 `../assets/hymn-artwork/morning-star.jpg` 导入；
   - 校验 126 首全部解析成功且不回退到默认图；
   - 校验《安静》两版对应不同封面；
   - 新增断言：12 张新封面全部被使用、分布均衡（每张 ≥4 首且 ≤20 首）、`hymn-artwork.ts` 不再依赖每日经文图库。
2. **`apps/app/test/record-artwork.test.ts`**：
   - 保持全部现有旋转/暂停/reducedMotion 测试通过；新增轻量断言确认不再使用 `c.text` 作为唱片底色。

---

## 6. 视觉验收检查表与真机步骤

### 6.1 离屏矩阵自查（先看清再装机）
运行生成脚本后，用 `montage` / `sharp` 产出 `.ai-runs/20261206-hymn-artwork-luminous-reset/evidence/artwork-matrix.jpg`，包含：
- 12 张 1:1 诗歌封面（大图 + 48dp 方卡实尺 + 36dp 浅边圆盘旋转 35° 模拟）；
- 8 张 1.55:1 平台歌单封面；
- 3 张默认兜底图。
coder 必须先用 `read_file` 亲眼审视这张拼图，若发现任何一张偏灰、发脏、过曝惨白、线条太细看不清或太粗显廉价，必须先调脚本重生成，直到全部协调高级。

### 6.2 Android 真机验收（按 `docs/native-device-build.md`，序列号 `224066a3`）
打包 Release APK（`EXPO_PUBLIC_BIBLE_SERVER_URL=https://www.enochjs.top`，`npm run build:android --workspace @selah/app`），核对签名与版本后 `adb install -r` 覆盖安装（保留用户数据，不升版本），逐项截图存至 `.ai-runs/20261206-hymn-artwork-luminous-reset/evidence/`，结果写入 `checklist.md`：

| ID | 场景 | 检查点 | 截图文件 |
|---|---|---|---|
| H1 | 聆听页（正在播放《主如明亮晨星》） | 上方 48dp 卡片封面清亮温暖、有 1px 浅边利落不糊；下方 36dp 迷你播放器浅边唱片通透明亮、无黑框感、旋转不违和 | `h1-music-playing.png` |
| H2 | 聆听页（切换另一首诗歌，如《安静》或《10000 Reasons》） | 不同主题封面明显区分、整体仍属同一品牌家族、明亮向上 | `h2-music-second-song.png` |
| H3 | 平台歌单页（8 张横版封面网格） | 8 张横版封面全部清亮柔和统一，无一张旧暗沉 AI 图残留，文字与封面比例协调 | `h3-playlists-grid.png` |
| H4 | 展开播放页（有歌词模式） | 顶部小图为 44×44 正方形（不变形）、细边利落，整体安静和谐 | `h4-now-playing-lyrics.png` |
| H5 | 展开播放页（无歌词大封面模式，可挑一首无歌词歌曲或内置示例） | 220dp 大封面水彩光晕和纸纹细腻耐看、不粗糙不廉价、有细边 | `h5-now-playing-cover.png` |
| H6 | 首页「此刻的赞美」卡片 | 52×52dp 封面清亮，与上方每日经文自然实拍形成优雅层次对比（经文静谧、诗歌明亮） | `h6-home-worship.png` |
| H7 | 静夜深色主题下的聆听页与迷你播放器 | 浅色光晕封面在深色界面下边缘干净（`c.border`），唱片无奇怪白锯齿或刺眼外框 | `h7-night-music.png` |
| H8 | 宽屏 Web（`npm run web`，1280 宽） | 桌面端 42dp 唱片与歌单 3 列网格协调美观 | `h8-desktop-music.png` |

最后拼一张前后对比图 `evidence/compare.png`（左：`reference/before-music-screen.jpg`，右：`evidence/h1-music-playing.png`），连同 `evidence/artwork-matrix.jpg`、`evidence/checklist.md` 与 `prev-summary.md` 交 owner 审阅。测完记得将手机主题恢复为橄榄主题、不留临时状态。

---

## 7. 不做什么（范围边界）

- 不改每日经文卡片、每日经文图库（`apps/app/assets/daily-artwork/**`）或分享图。
- 不改服务端歌单/歌曲数据、不改音频播放逻辑、不改 `PlayerBar` 布局结构。
- 不新增 npm 依赖，不改 `docs/deployment.md`，不升 `app.json` 版本号，不 commit / push。
- 本轮不自动触发 reviewer，先交 owner 实机验收审美效果。

---

## 8. 验证命令

```bash
cd /Users/fenghe/enochjs/selah   # Node 22.13+
node tools/assets/generate-hymn-artwork.mjs
npm run typecheck --workspace @selah/app
npm run lint --workspace @selah/app
npx --workspace @selah/app vitest run test/curated-hymn-cover.test.ts test/record-artwork.test.ts test/hymn-now-playing.test.ts test/music-layout.test.ts test/home-hymns.test.ts test/player-bar-entry.test.ts test/music-playlists-ui.test.ts
npm run verify
npm run build:app
# 真机：按 docs/native-device-build.md 打包 Android Release APK 并覆盖安装验收 §6
```
