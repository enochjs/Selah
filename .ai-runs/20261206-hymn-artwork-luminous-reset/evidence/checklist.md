# 视觉验收检查表（20261206-hymn-artwork-luminous-reset）

- 离屏多尺寸矩阵图：`evidence/artwork-matrix.jpg`（12 张 1:1 诗歌封面 + 48dp 方卡实尺 + 36dp 浅边唱片 35° 旋转模拟 + 8 张 1.55:1 平台歌单封面 + 3 张兜底图，历经 4 轮审美打磨；全部 23 张图通过感知亮度硬门槛校验：均值 `190.8–208.4` ∈ `[178, 236]`，亮度 `< 60` 暗像素 `0.00%`，亮度 `> 252` 纯白死曝 `0.0%–0.5%`）。
- Release APK：`apps/app/android/app/build/outputs/apk/release/app-release.apk`
  - 包名 / 版本：`app.selah.bible` `1.1.12`（`versionCode=16`，`arm64-v8a`）
  - 签名证书 SHA-256：`fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`
  - APK SHA-256：`93c54861840720a76d4e9addd258a19ef440fd8c080c200f6a539abfc8fbcebb`
- 真机连接状态（2026-12-06 09:52）：`adb devices -l` 为空，实体机 `224066a3` 当前未连接，H1–H7 与 `compare.png` 标为 **待验收**；连接设备后立即 `adb install -r` 覆盖安装并补齐全部真机截图与对比图。

| ID | 场景 | 状态 | 截图 / 说明 |
|---|---|---|---|
| H1 | 聆听页（正在播放《主如明亮晨星》） | 待验收 | 需连接真机 `224066a3` 采集 `h1-music-playing.png` |
| H2 | 聆听页（切换另一首诗歌，如《安静》或《10000 Reasons》） | 待验收 | 需连接真机 `224066a3` 采集 `h2-music-second-song.png` |
| H3 | 平台歌单页（8 张横版封面网格） | 待验收 | 需连接真机 `224066a3` 采集 `h3-playlists-grid.png`（桌面 Web 3 列网格已在 H8 验收） |
| H4 | 展开播放页（有歌词模式，44×44 正方形细边缩略图） | 待验收 | 需连接真机 `224066a3` 采集 `h4-now-playing-lyrics.png` |
| H5 | 展开播放页（无歌词 220dp 大封面模式） | 待验收 | 需连接真机 `224066a3` 采集 `h5-now-playing-cover.png` |
| H6 | 首页「此刻的赞美」52×52dp 封面卡片 | 待验收 | 需连接真机 `224066a3` 采集 `h6-home-worship.png` |
| H7 | 静夜深色主题下的聆听页与迷你播放器 | 待验收 | 需连接真机 `224066a3` 采集 `h7-night-music.png`（验收后恢复橄榄主题） |
| H8 | 宽屏 Web（1280 宽） | ✅ | `evidence/h8-desktop-music.png`：桌面端 3 列平台歌单全部 8 张清亮横版封面柔和统一无旧暗沉图残留；底部 42dp 浅边圆形唱片（`凡事都有神的美意` 麦金封面）去黑框后轻盈通透、比例协调 |

## 对比图
- `evidence/compare.png`：待连接真机采集 `h1-music-playing.png` 后与 `reference/before-music-screen.jpg` 并排拼接。
