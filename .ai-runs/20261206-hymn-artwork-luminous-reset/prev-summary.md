# Round 1 交付摘要（20261206-hymn-artwork-luminous-reset · 方案 A 印象派日光油画）

## 1. 审美方向迭代与改动清单（均在 plan.md §1 白名单内）

- **弃用程序 SVG 渐变图标，全面落地 owner 拍板的「方案 A：印象派日光油画」体系**：
  - 独立绘制并人工复核 12 张 `1024×1024` 高明度印象派油画/水粉亚麻底稿（莫奈 / 索罗亚日光笔触，归档于 `storage/imports/hymn-artwork/2026-12-06/`，git 忽略；首版 `warm-grace` 含心形云，复查发现后已重绘为纯自然玫瑰金朝霞花海）。
  - 新增 `tools/assets/generate-hymn-artwork.mjs`（仅用仓库既有 `sharp`）：从 12 张底稿确定性派生 12 张 1:1 诗歌封面（`640×640` q=88）、8 张 1.55:1 平台歌单横版封面（`930×600` q=86，按 `focusY` 精准取景）与 3 张默认兜底图（`900×600` q=86），带极轻微暗部提亮保底与全量感知亮度硬门槛校验（23/23 均值 `188.8–218.1`、暗像素 `0.00%`、死白 `0.0–0.6%`），并生成 `evidence/artwork-matrix.jpg`。
  - 新增 `apps/app/assets/hymn-artwork/README.md`，同步更新根 `AGENTS.md` 第 17–18 条诗歌配图规范。
- **诗歌封面解耦与 126 首重映射**：
  - 重写 `apps/app/src/data/hymn-artwork.ts`：完全脱离每日经文图库与旧歌单图，仅注册 12 张独立诗歌封面。
  - 重写 `apps/app/src/data/hymn-cover-assignments.json`：100% 覆盖线上全部 126 首公开诗歌 ID（《主如明亮晨星》→ `morning-star`，《安静》两版分属 `still-waters` / `olive-peace`，《哈利路亚》/《10000 Reasons》→ `sunrise-praise` 等），12 张封面均衡分配（每张 9–14 首）。
- **控件层提亮与比例修正**：
  - `apps/app/src/features/audio/RecordArtwork.tsx`：外圆由 `c.text` 深黑改为 `c.surface` + `1px c.border` 轻盈浅边，中心孔改为 `6×6dp` 浅边圆环，保留全部 native driver 旋转/暂停/reducedMotion/后台清理逻辑。
  - `apps/app/src/features/audio/HymnNowPlaying.tsx`：有歌词模式顶部缩略图 `42×48` → `44×44`（1:1 正方形）并补 `1px c.border`；220dp 大封面补 `1px c.border`。
  - `apps/app/src/features/audio/LastHymnCard.tsx`（48×48dp）与 `apps/app/src/features/home/HomeHighlights.tsx`（52×52dp）均补 `1px c.border`。
- **测试更新与工作区保护**：
  - 更新 `apps/app/test/curated-hymn-cover.test.ts` 与 `apps/app/test/record-artwork.test.ts`。
  - 严守范围：未触碰 `docs/deployment.md`、`apps/app/assets/daily-artwork/**`、`apps/app/app.json` 及工作区中其他非本任务文件；未做 git commit/push，暂未交 reviewer。

## 2. 验证与真机装包结果

| 检查项 | 结果 |
|---|---|
| `node tools/assets/generate-hymn-artwork.mjs --matrix .ai-runs/20261206-hymn-artwork-luminous-reset/evidence/artwork-matrix.jpg` | ✅ 通过（23/23 通过亮度/0% 暗像素/过曝校验） |
| `npm run verify`（两 workspace typecheck、lint、133 个 `@selah/app` 测试文件、`@selah/server`、Python 资源测试、`check:content`） | ✅ 通过（exit 0） |
| `npm run build:app` | ✅ 通过（`dist` 导出成功） |
| `EXPO_PUBLIC_BIBLE_SERVER_URL=https://www.enochjs.top npm run build:android --workspace @selah/app` | ✅ 通过（`app.selah.bible 1.1.12 (16)`，`arm64-v8a`，签名 `fac61745...3b9c`，APK SHA-256 `4021347f...8109`） |
| 真机 `224066a3` `adb install -r` 与回读校验 | ✅ 通过（装机后 `base.apk` SHA-256 `4021347f...8109` 一致，用户数据保留） |
| 真机与宽屏视觉验收 | ✅ H2（聆听页）、H6（首页此刻的赞美）、H8（1280 宽屏 8 歌单 + 42dp 唱片）、`compare.png` 已验收通过；H1/H3/H4/H5/H7 因手机中途自动息屏锁屏暂待解锁补拍 |
