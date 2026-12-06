# 视觉验收检查表（20261206-hymn-artwork-luminous-reset · 方案 A 印象派日光油画）

- **视觉方向**：经 owner 拍板弃用「渐变色块 + 白色线稿图标」，全面采用 **方案 A：印象派日光油画（莫奈 / 索罗亚式晨光笔触）** 独立诗歌与歌单封面体系。
- **离屏多尺寸矩阵图**：`evidence/artwork-matrix.jpg`（12 张 1:1 诗歌封面 + 48dp 方卡实尺 + 36dp 浅边唱片 35° 旋转模拟 + 8 张 1.55:1 平台歌单封面 + 3 张兜底图；全部 23 张通过感知亮度硬门槛校验：均值 `188.8–218.1` ∈ `[178, 236]`，亮度 `< 60` 暗像素 `0.00%`，亮度 `> 252` 纯白死曝 `0.0%–0.6%`）。
- **Release APK 与真机安装回读**：
  - 构建产物：`apps/app/android/app/build/outputs/apk/release/app-release.apk`
  - 包名 / 版本：`app.selah.bible` `1.1.12`（`versionCode=16`，`arm64-v8a`）
  - 签名证书 SHA-256：`fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`（与已装旧包一致）
  - APK SHA-256：`4021347fdc43bdb7653551f26f67bad8d41f8f0b7143c04314841d161fe88109`（`adb -s 224066a3 install -r` 覆盖安装后回读真机 `base.apk` SHA-256 完全一致；`firstInstallTime=2026-12-05 21:28:12`、`dataDir=/data/user/0/app.selah.bible` 完整保留）
- **真机截图状态**：完成 H2、H6 真机实拍与 `compare.png` 后，手机 `224066a3` 触发息屏锁屏（`mDreamingLockscreen=true`），H1、H3、H4、H5、H7 待解锁后补齐（不绕过锁屏）。

| ID | 场景 | 状态 | 截图 / 说明 |
|---|---|---|---|
| H1 | 聆听页（正在播放《主如明亮晨星》） | 待解锁补拍 | 新版 APK 已装机；待解锁 `224066a3` 补拍 `h1-music-playing.png` |
| H2 | 聆听页（播放《哈利路亚》`sunrise-praise`） | ✅ | `evidence/h2-music-second-song.png`：上方 48×48dp 朝霞油画封面明亮饱满、1px 细边利落；下方 36×36dp 浅边唱片去黑框后轻盈通透、旋转无违和 |
| H3 | 平台歌单页（手机 8 张横版封面网格） | 待解锁补拍 | 8 张横版印象派油画封面已在桌面 Web H8 全量验收；待解锁补拍手机端 `h3-playlists-grid.png` |
| H4 | 展开播放页（有歌词模式，44×44 正方形细边缩略图） | 待解锁补拍 | 代码已改完并通过单测；待解锁补拍 `h4-now-playing-lyrics.png` |
| H5 | 展开播放页（无歌词 220dp 大封面模式，《出埃及记》钢琴版） | 待解锁补拍 | 代码已改完并通过单测；待解锁补拍 `h5-now-playing-cover.png` |
| H6 | 首页「此刻的赞美」52×52dp 封面卡片 | ✅ | `evidence/h6-home-worship.png`：《凡事都有神的美意》金黄麦浪油画封面清亮有细边，与上方每日经文（`耶利米书 17:8`）自然实拍形成「画 × 影」高级层次对比 |
| H7 | 静夜深色主题下的聆听页与迷你播放器 | 待解锁补拍 | 待解锁补拍 `h7-night-music.png` 并恢复橄榄主题 |
| H8 | 宽屏 Web（1280 宽） | ✅ | `evidence/h8-desktop-music.png`：3 列平台歌单全部 8 张印象派油画横版封面阳光柔和统一、零旧暗沉图残留；底部 42dp 浅边圆形唱片（`凡事都有神的美意` 麦浪油画）协调耐看 |

## 对比图
- `evidence/compare.png`：左为重构前真机聆听页（`reference/before-music-screen.jpg`），右为重构后真机聆听页（`evidence/h2-music-second-song.png`）。
