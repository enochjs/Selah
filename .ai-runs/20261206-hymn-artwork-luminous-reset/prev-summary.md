# Round 1 交付摘要（20261206-hymn-artwork-luminous-reset）

## 1. 改动清单（全部在 plan.md §1 白名单内）

- **晨曦水彩光晕 × 极简自然意象生成脚本与 23 张封面素材**：
  - 新增 `tools/assets/generate-hymn-artwork.mjs`（仅使用仓库既有 `sharp`）：四层质感配方（暖雅底光层 + 6 层高斯柔化水彩光晕与中心暖白高光 + 冷压水彩纸棉纤维肌理 + 极克制暖象牙白 `#FFFDF8` 细线自然意象与 18% 同色系柔影），内建全量感知亮度硬门槛校验与多尺寸矩阵拼图导出。
  - 新增 `apps/app/assets/hymn-artwork/*.jpg`（12 张 640×640，q=88）与 `apps/app/assets/hymn-artwork/README.md`，历经 4 轮离屏自查打磨（优化边缘色温防发白、区分 `golden-wheat` 麦束与 `olive-peace` 橄榄环、改为连续八芒星 `morning-star`、改为纯光细线十字 `warm-grace`、改为自然 S 形通光小径 `clear-path`）。
  - 替换 `apps/app/assets/playlist-covers/*.jpg`（8 张 930×600，q=86，文件名不变）与 `apps/app/assets/images/{morning,mountains,quiet-lake}.jpg`（3 张 900×600，q=86），彻底清除旧 AI 暗沉歌单图与阴沉山谷兜底图。
  - 产出 `evidence/artwork-matrix.jpg`；全部 23 张图感知亮度均值 `190.8–208.4`（∈ `[178, 236]`），暗像素（`< 60`）`0.00%`，死白像素（`> 252`）`0.0%–0.5%`。
- **诗歌封面解耦与 126 首重映射**：
  - 重写 `apps/app/src/data/hymn-artwork.ts`：彻底断开对 `daily-verse-artwork-assets.ts` 与 `assets/playlist-covers/*` 的依赖，仅注册 12 张独立诗歌封面。
  - 重写 `apps/app/src/data/hymn-cover-assignments.json`：覆盖线上全部 126 首公开诗歌 ID（《主如明亮晨星》→ `morning-star`，《安静》两版分别映射 `still-waters` 与 `olive-peace`，《10000 Reasons》→ `sunrise-praise` 等），12 张封面每张分配 9–14 首，分布均衡。
- **控件层提亮与比例修正**：
  - `apps/app/src/features/audio/RecordArtwork.tsx`：外圆由深黑 `c.text` 改为轻盈 `c.surface` + `1px c.border` 细边（图片尺寸相应扣除 2px 边框宽度防裁切），中心孔改为 `6×6dp` 浅边圆环；保留全部旋转、暂停、reducedMotion 与后台清理行为。
  - `apps/app/src/features/audio/HymnNowPlaying.tsx`：有歌词模式顶部缩略图 `42×48` → `44×44`（1:1 正方形）并补 `1px c.border`；220dp 无歌词大封面补 `1px c.border`。
  - `apps/app/src/features/audio/LastHymnCard.tsx`（48×48dp）与 `apps/app/src/features/home/HomeHighlights.tsx`（52×52dp）均补 `1px c.border` 细描边。
- **测试与规则同步**：
  - 更新 `apps/app/test/curated-hymn-cover.test.ts`（校验 12 张独立封面、126 首全覆盖、分布均衡及不依赖每日经文/歌单图）与 `apps/app/test/record-artwork.test.ts`（新增去黑框浅边样式断言）。
  - 更新根 `AGENTS.md` 第 17–18 条诗歌配图规范。
  - 工作区保护确认：未触碰 `docs/deployment.md`、`apps/app/assets/daily-artwork/**`、`apps/app/app.json` 及工作区中其他已有改动文件，未做 git commit/push。

## 2. 验证命令与结果

| 命令 / 检查项 | 结果 |
|---|---|
| `node tools/assets/generate-hymn-artwork.mjs --matrix .ai-runs/20261206-hymn-artwork-luminous-reset/evidence/artwork-matrix.jpg` | ✅ 通过（23/23 通过亮度、暗像素 0% 与过曝校验） |
| `npm run verify`（两 workspace typecheck、lint、133 个 `@selah/app` 单测文件、`@selah/server` 单测、Python 资源测试、`check:content`） | ✅ 通过（exit 0） |
| `npm run build:app` | ✅ 通过（`dist` 导出成功，12+8+3 新封面已全部打入 bundle） |
| `EXPO_PUBLIC_BIBLE_SERVER_URL=https://www.enochjs.top npm run build:android --workspace @selah/app` | ✅ 通过（`app.selah.bible 1.1.12 (16)`，`arm64-v8a`，签名 `fac61745...3b9c`，APK SHA-256 `93c54861...cebb`） |
| 宽屏 Web 1280px 验收（H8） | ✅ 通过（`evidence/h8-desktop-music.png`） |

## 3. 待完成项（等待实体机连接）

- **Android 真机装包与 H1–H7、`compare.png`**：当前 `adb devices -l` 未检测到实体机 `224066a3`。Release APK 已构建并通过签名/版本校验，待连接手机并解锁 USB 调试后，即可立即 `adb install -r` 覆盖安装并采集 H1–H7 与前后对比图 `evidence/compare.png`。
