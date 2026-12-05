# 视觉验收检查表（20261204-daily-verse-visual-reset）

- Release APK：`apps/app/android/app/build/outputs/apk/release/app-release.apk`
  - 包名 / 版本：`app.selah.bible` `1.1.10`（`versionCode=14`，`arm64-v8a`）
  - 签名证书 SHA-256：`fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`（与已装旧包签名一致）
  - APK SHA-256：`bef969d1a7098e6540dbc089d65427edc1a4baeb0161f6769568f230c04a424e`（装机后真机 `base.apk` 回读 SHA-256 完全一致）
- 真机环境：实体机 `224066a3`（PJE110），`adb install -r` 覆盖安装，用户数据完整保留（`firstInstallTime=2026-11-30 23:02:00`，`dataDir=/data/user/0/app.selah.bible`）。
- 验收后真机恢复确认：`Override size: 1080x2376`、`Override density: 480`、`font_scale: 1.0`，App 恢复为「橄榄」主题 + 英文主读。
- 注：今日设备日期为 `2026-12-05`（未改系统时间），首页当日经文为 `以弗所书 3:16`（配图 `29184690`）；`2026-12-04 以西结书 36:26` 在连续 7 天拼图 `v13-week.png` 第 2 帧中呈现。

| ID | 场景 | 状态 | 截图 / 实测说明 |
|---|---|---|---|
| V1 | 360dp，fontScale 1.0，首页首屏 | ✅ | `evidence/v1-home-360.png`：顶栏仅眉标与可点日期 `2026年12月5日 ›`；4 个线性图标等大无实心圆；操作栏纯纸色无底图透出；6 段纸色渐变无分界线；「继续阅读」标题、预览及双按钮顶部露出；上下两卡眉标左缘齐平（123px） |
| V2 | 412dp，fontScale 1.0 | ✅ | `evidence/v2-home-412.png`（`wm density 420` 模拟 412dp）：中文仅 2 行无提前换行，视觉比例舒展，「继续阅读」全卡及「今日记忆」顶部均露出 |
| V3 | 主读英文（设置切换） | ✅ | `evidence/v3-home-en.png`：Source Serif 4 英文在上、中文在下，字号与色阶层级清晰，图标组不拥挤 |
| V4 | 播放中 | ✅ | `evidence/v4-playing.png`：仅播放键转为柔和浅底圆 Pause，其余 3 图标静止不变；首页无第二套播放控制；Shell 右上角无重复「正在播放」入口 |
| V5 | 循环开 + 播放中 | ✅ | `evidence/v5-loop.png`：Pause 与 Repeat1 两枚柔和浅底圆互不拥挤；真机 `dumpsys media_session` 实测 `以弗所书 3:16`（单节 4.77s）在循环开启后连续 13.5s 保持 `state=PLAYING(3)`，确认原生单节循环回到本节开头 |
| V6 | 离开首页去「我的」 | ✅ | `evidence/v6-elsewhere.png`：右上角出现正在播放波形入口（`content-desc="当前播放：以弗所书 3:16，播放中"`），可正常暂停与续播 |
| V7 | 不可用经节（缺录或无法定位） | 说明（单测覆盖） | 已全量扫描 `packages/content/data/daily-verses.json` 截至 `2026-12-05` 的全部 34 条往日经文 × 中/英双语，在生产资源服务（`https://www.enochjs.top`）下 68 项均具备完整对齐的 `verseFiles`（0 条缺录/未对齐），且 Release 构建强制校验 `EXPO_PUBLIC_BIBLE_SERVER_URL`，真机不修改代码/数据无法自然触发不可用态。禁用图标态、点击展开单行说明与阻止起播行为已由单测 `daily-scripture-playback.test.ts`（P7）与 `home-passage.test.ts` 覆盖通过 |
| V8 | 往日经文弹窗：长出处 | ✅ | `evidence/v8-long-ref.png`（`2026-12-01 帖撒罗尼迦前书 5:17`，7 字书卷名；注：`2026-12-25` 为未来日期未出现在往日弹窗中）：出处独占一行无截断，4 图标在第二行右对齐 |
| V9 | 往日经文弹窗：最长（`2026-11-24 约书亚记 24:15`）/ 最短（`2026-12-01 帖前 5:17`） | ✅ | `evidence/v9-longest.png`（短横幅，卡片总高 478.7dp，中英全文无截断）、`evidence/v9-shortest.png`（高横幅，卡片总高 367.7dp，留白均衡）。按 360×792dp 首屏实测推算：首页卡片顶边 120.0dp、底栏顶边 ~726.7dp，即使是最长经文，底边 ≤ 598.7dp，加 16dp 间距后仍为「继续阅读」留出 ≥ 112dp，稳定露出标题与预览 |
| V10 | fontScale 1.3、1.5（360dp） | ✅ | `evidence/v10-font13.png`、`evidence/v10-font15.png`：两档超大字号下均无截断、无重叠，出处自动独占一行、4 图标右对齐保持 44dp 点击区，首屏仍露出「继续阅读」标题 |
| V11 | 静夜主题 | ✅ | `evidence/v11-night.png`：卡片采用深色纸 `dailyPaper`（`#171F2A`）与 6 段深色无痕渐变，与晨雾河湾过渡干净不发脏，文字对比度清晰（主文/副文均 ≥ 4.5:1） |
| V12 | 分享：方图和竖图 | ✅ | `evidence/v12-share-square.png`、`evidence/v12-share-portrait.png`：与首页同图（`29184690`），浅纸色文字在上、自然摄影在下，按 `focusY` 裁切且纸色过渡自然 |
| V13 | 连续 7 天的图（往日经文翻看） | ✅ | `evidence/v13-week.png`（`2026-12-05` 至 `2026-11-29` 七天拼图）：7 张图互不重复，整体自然光影色调统一、无出戏画面 |
| V14 | 宽屏（Web 1280 宽） | ✅ | `evidence/v14-desktop.png`：双栏布局协调，横幅高度克制，眉标与操作栏对齐 |

## 对比图
- `evidence/compare.png`（同步副本：`compare.png`）：将 `reference/before-good-shepherd.jpg`、`reference/codex-rejected.jpg` 与真机 360dp `evidence/v1-home-360.png` 三联并排拼接，便于直接做审美对照验收。
