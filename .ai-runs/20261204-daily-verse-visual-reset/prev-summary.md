# Round 1 交付摘要（20261204-daily-verse-visual-reset）

## 1. 改动清单（本轮自身改动全部在 plan.md §2 白名单内）

- **§0 隔离与基线**：
  - 建立基线 ref `refs/ai-runs/20261204-daily-verse-visual-reset/baseline`（`984bf0d49ed9f15caac23a9b0f38aeee9d4107e5`）；备份原图库清单至 `reference/sources.before.json`。
  - 范围检查说明：本轮自身改动的 **136 个文件** 100% 匹配 `allowlist.regex`（`SCOPE OK`）。在真机截图期间（2026-12-05 20:11），工作区中另出现 2 个非本任务改动文件（`apps/app/src/domain/download-manager.ts`、`apps/app/test/download-performance.test.ts`）以及 planner 于 09:05 更新的 `.ai-runs/20261204-daily-verse-visual-reset/plan.md`；按 §0.1/§9 约束未触碰、未回滚任何工作区外部改动。
- **§3 插图体系（40 张：14 既有 Pexels + 26 新增 CC0）**：
  - 按 `artwork-selection.json` 限速下载 26 张新增 CC0 原图至 `storage/imports/daily-artwork/2026-12-05/originals/`（git 忽略），并完成全部 40 张全尺寸人工复查（首轮拦下 5 张人物/水印图与 1 张电线图并由 planner 替换为洁净版本）。
  - 删除 29 组旧图（58 个 `.jpg` 文件），派生 26 组 `1080` 宽主图（`wm2183587` `-modulate 100,78`，`wm2273886` `-modulate 100,90`）与 `180×320` backdrop。
  - 更新 `apps/app/assets/daily-artwork/sources.json`、新增 `apps/app/assets/daily-artwork/README.md`、重新生成 `apps/app/src/data/daily-verse-artwork-assets.ts` 与 `evidence/artwork-pool-final.jpg`。
  - 重写 `apps/app/src/data/daily-verse-artwork.ts`：移除 `legacyIndex` 与 `dailyVerseHomeArtwork`，实现按日期升序、与输入顺序无关的 7 天不重复选图，暴露 `focusY`/`width`/`height` 与 `dailyVerseArtworkForShare`（旧/已删 `artworkId` 自动安全回退）。
- **§4.6 色板与 §4 卡片视觉重写**：
  - `apps/app/src/shared/theme-palettes.ts`：为 olive / mist / night / redemption 四个主题新增 `dailyPaper`、`dailyInk`、`dailyMutedInk`（全主题文本对比度通过单测 ≥4.5:1 校验）。
  - `apps/app/src/features/daily-verse/DailyVerseCard.tsx`：推倒重写卡片视觉（20 圆角 + `dailyPaper` + `1px c.border`；左 `c.primary` 眉标 + 右可点日期 `›`，往日弹窗无 `onArchive` 时退回纯文字；中英经文字体用 `fonts.scriptureZh` / `fonts.scriptureEn`，中文 `textBreakStrategy="simple"` + `lineBreakStrategyIOS="standard"`；操作栏左出处、右 4 个等大 20dp 线性图标无实心圆，长出处时出处单行不截断、图标组 `marginLeft: "auto"` 右对齐换行；纯函数 `dailyBannerHeight` + `focusCropFrame` 按 `focusY` 裁切 + 6 段无痕 `dailyPaper` 顶部渐变 + 薄纱 + 加载失败纯纸色兜底）。
- **§5 播放审计与修复**：
  - `apps/app/src/features/audio/useScripturePlayback.ts`：对齐 `primaryLocale ?? locale` 取值（P1）。
  - `apps/app/src/features/audio/AudioProvider.tsx`（仅改 passage 分支）：修复 P8/C6——正在播放每日经文 passage 时切换主读语言，调用 `session.pause()` 暂停旧语言且不自动起播新语言，卡片正确回到未播放态并切换至新语言目标。
- **往日经文缩略图与分享图**：
  - `apps/app/src/features/daily-verse/DailyVerseArchiveDialog.tsx`、`DailyVerseShareArtwork.tsx`、`share-image.web.ts` 接入 `focusY` 裁切（分享图保持固定浅纸色，不跟随深色主题）。
- **清理旧截图与测试补强**：
  - 删除 Codex 被否决版本的 12 张旧截图 `docs/screenshots/2026-12-04-daily-verse-*.png`。
  - 重写/新增 `apps/app/test/daily-verse-artwork.test.ts`、`apps/app/test/daily-verse-card.test.ts`、`apps/app/test/daily-scripture-playback.test.ts`（覆盖 §3.6 全部 5 项、§4.3/§4.6 高度/裁切/对比度/渲染、§5 P1–P9）。

## 2. 验证命令与结果

| 命令 / 检查项 | 结果 |
|---|---|
| `npm run verify`（含两 workspace `typecheck`、`lint`、132 个 `@selah/app` 测试文件、`@selah/server` 测试、Python 资源测试、`check:content`） | ✅ 通过（exit 0） |
| `npm run build:app` | ✅ 通过（`dist` 导出成功） |
| B2 禁用 ID 全仓 grep（`apps/app/src`、`apps/app/assets`、`packages/content`） | ✅ 通过（0 命中） |
| 本轮改动范围核查（vs `allowlist.regex`） | ✅ 自身 136 项全匹配白名单（见 §1 并发外部文件说明） |
| `EXPO_PUBLIC_BIBLE_SERVER_URL=https://www.enochjs.top npm run build:android --workspace @selah/app` | ✅ 通过（`app.selah.bible 1.1.10 (14)`，`arm64-v8a`，签名 `fac61745...3b9c`，APK SHA-256 `bef969d1...424e`） |
| 实体机 `224066a3` `adb install -r` 与回读校验 | ✅ 通过（`firstInstallTime=2026-11-30 23:02:00` 保留，装机后 `base.apk` SHA-256 与构建产物一致） |
| §6 真机 + Web 视觉验收（V1–V14）与 `compare.png` | ✅ V1–V6、V8–V14 全部实机/Web 截图验收通过；V7 因线上全部 34 条往日经文中英音频齐全，由单测 P7 + `home-passage.test.ts` 覆盖并在 `evidence/checklist.md` 如实说明 |
| 实体机状态恢复确认 | ✅ `Override size: 1080x2376`、`Override density: 480`、`font_scale: 1.0`，App 恢复为「橄榄」主题 + 英文主读 |

## 3. 交付物路径（按 §11 暂不提交 git、暂不交 reviewer，待 owner 审美确认）

- 三联对比图：`.ai-runs/20261204-daily-verse-visual-reset/evidence/compare.png`（及根目录副本 `compare.png`）
- 视觉验收检查表：`.ai-runs/20261204-daily-verse-visual-reset/evidence/checklist.md`
- 最终 40 张图库总览：`.ai-runs/20261204-daily-verse-visual-reset/evidence/artwork-pool-final.jpg`
- 全部场景截图：`.ai-runs/20261204-daily-verse-visual-reset/evidence/v1-home-360.png` ～ `v14-desktop.png`
- 基线 Diff：`.ai-runs/20261204-daily-verse-visual-reset/review.diff`
