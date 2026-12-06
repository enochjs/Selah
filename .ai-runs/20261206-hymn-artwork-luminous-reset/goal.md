# 诗歌封面、平台歌单封面与唱片样式视觉重构

run-id：`20261206-hymn-artwork-luminous-reset`
仓库：`/Users/fenghe/enochjs/selah`（分支 `main`，当前工作区仅 `docs/deployment.md` 有未提交改动，实施时严禁误触）
参考图：
- `reference/before-music-screen.jpg`（用户反馈“灰暗、不够积极向上”的真机截图）
- `reference/old-covers-sheet.jpg`（旧兜底图与 8 张旧 AI 暗沉歌单封面总览）
- `reference/live-hymns-snapshot.json`、`reference/live-playlists-snapshot.json`（线上 126 首公开诗歌与 8 个平台歌单快照）

## 需求原意

用户反馈聆听页与迷你播放器里的诗歌封面“灰暗、不够积极向上”，Codex 刚改了一版（commit `978ede5`）后用户依然不满意。根因在于：
1. 42/126 首诗歌直接复用了 8 张旧 AI 暗沉歌单图（暗棕壁挂十字架、昏暗教堂背影、暗窗祈祷人像、雨天灰花、深木桌、昏暗录音棚麦克风等），压抑且与 Selah 清爽自然气质割裂；
2. 其余 84 首借用了为“2.4:1 宽幅 + 顶部纸色渐变”挑选的每日经文低饱和灰雾/旷野图，缩到 48×48dp 方卡和 36×36dp 圆形唱片后变成上灰下黑的一团糊；
3. 默认兜底图 `morning.jpg` 本身阴沉，且 `RecordArtwork` 旋转唱片套了深黑绿（`c.text`）外圈和粗黑中心孔，进一步压暗小图，风景照旋转时地平线歪斜违和；
4. `HymnNowPlaying.tsx` 歌词模式顶部缩略图为 `42×48` 非正方形，轻微变形。

owner 已确认重构方向（2026-12-06）：
- 采用 **「晨曦水彩光晕 × 极简自然意象」** 独立诗歌视觉体系，与每日经文的自然实拍拉开层次（经文静谧克制，诗歌明亮温暖向上）；
- **12 张 1:1 诗歌主题封面** + **8 张 1.55:1 同系列平台歌单横版封面**（彻底替换全部 8 张旧 AI 暗沉歌单图）+ **3 张同系列清亮兜底图**；
- 同步优化 `RecordArtwork` 去黑框提亮、修掉 `42×48` 缩略图比例，为浅色封面补极细浅描边；
- 按 owner 视觉类改动惯例：**本轮先不开自动 reviewer**，做好真机验收与对比图后先交 owner 实机看效果，owner 满意后再决定是否进入评审。

## 约束

1. 遵守仓库根 `AGENTS.md` 与 `apps/app/AGENTS.md`（特别是「界面设计与审美」「验证与部署」及诗歌配图规则）。
2. 不新增任何 npm 依赖；使用仓库已安装的 `sharp`（Node 22.13+）以确定性脚本生成全部封面素材，脚本保留在 `tools/assets/` 便于后续微调和复现。
3. **审美红线**：严禁耶稣画像及任何人物面容/身形/剪影；严禁暗棕十字架、教堂、蜡烛、咖啡、录音棚麦克风、阴天乌云、灰暗低亮度画面。全套封面必须**高明度、温暖、清透、积极向上**，与 Selah 橄榄纸色（`#F8F7F3` / `#FFFFFF`）和静夜深色主题均协调耐看。
4. 严禁修改每日经文图库（`apps/app/assets/daily-artwork/**`）及每日经文卡片；诗歌封面体系须与每日经文彻底解耦。
5. 严禁触碰工作区中已有的 `docs/deployment.md` 修改，不升 `app.json` 版本号，不做 `git commit` / `git push`，不反向合并 `stage`。
6. `RecordArtwork` 必须保留现有 native driver 旋转、暂停保留角度、reducedMotion 与后台自动停止及卸载清理行为（既有单测不得退化）。

## 验收标准（可测试或截图核对）

### A. 封面视觉体系与资产质量
- A1 `tools/assets/generate-hymn-artwork.mjs` 可一键重复运行并确定性输出：
  - 12 张 1:1 诗歌封面：`apps/app/assets/hymn-artwork/<id>.jpg`（640×640，JPEG q=88）；
  - 8 张 1.55:1 平台歌单横版封面：`apps/app/assets/playlist-covers/<slug>.jpg`（930×600，JPEG q=86，文件名保持与 `playlist-covers.ts` 完全兼容）；
  - 3 张默认兜底图：`apps/app/assets/images/{morning,mountains,quiet-lake}.jpg`（900×600，JPEG q=86）。
- A2 **明度与色彩硬门槛（脚本自动校验并写入测试/检查表）**：每张封面在 CIE Lab / 亮度空间平均亮度高（换算 sRGB 感知亮度 mean luminance ∈ [178, 236]，无大片深黑/暗棕像素：像素亮度 < 60 的占比为 0%），色温温暖清透，肉眼观感积极向上、不发灰、不惨白过曝。
- A3 **多层级细节质感**：每张封面须包含「暖底色 + 多层柔和径向光晕（高斯柔化）+ 微妙水彩纸肌理（3–5% 低对比噪点）+ 居中的极克制浅米白/柔金细线自然意象」，不能做成廉价单色线性渐变或粗糙扁平图标。
- A4 **小尺寸与旋转适配**：主意象位于中心 50–60% 安全区内，采用向心、对称或轻盈上升构图（无生硬贯穿画面的深色水平地平线）；缩到 36×36dp 圆形唱片（含中心孔）与 48×48dp 圆角方卡时主体清晰、边缘干净、旋转不违和。
- A5 旧的 8 张 AI 暗沉歌单图与 `morning.jpg` 阴沉山谷图已彻底替换，磁盘中不再残留。

### B. 诗歌映射与解耦
- B1 `apps/app/src/data/hymn-artwork.ts` 不再导入 `daily-verse-artwork-assets.ts` 或 `assets/playlist-covers/*`，仅注册 12 张 `assets/hymn-artwork/*.jpg`。
- B2 `apps/app/src/data/hymn-cover-assignments.json` 覆盖线上全部 126 首公开诗歌 ID（与 `reference/live-hymns-snapshot.json` 100% 一致），每条映射到 12 张新封面 ID 之一；按歌名与歌单主题精准匹配（如《主如明亮晨星》→ `morning-star`，《安静》两版分属不同清亮封面），且 12 张封面分布均衡（每张 6–16 首）。
- B3 未收录进 `hymn-cover-assignments.json` 的新歌及本地录音，均回退到清亮的新 `images.morning`（不再是阴沉山谷）。
- B4 `AGENTS.md` 中诗歌配图规范同步更新为优先选用 `apps/app/assets/hymn-artwork/` 的清亮主题封面，与代码事实一致。

### C. 控件视觉与比例优化
- C1 `RecordArtwork.tsx`：去掉深黑绿外圈（`c.text`）和粗黑中心孔，改为轻盈浅边（`backgroundColor: c.surface` + `borderWidth: 1, borderColor: c.border`）与柔和浅边中心孔（6×6dp、`borderWidth: 1, borderColor: c.border`），在浅色（橄榄）和深色（静夜）主题下都精致通透。
- C2 `HymnNowPlaying.tsx`：有歌词模式顶部缩略图从 `42×48` 修正为 `44×44`（1:1 正方形，`borderRadius: 10`），并和 220dp 无歌词大封面一样带极细浅描边（`borderWidth: 1, borderColor: c.border`），避免浅色封面边缘与纯白背景融成一片。
- C3 `LastHymnCard.tsx`（48×48dp）和 `HomeHighlights.tsx`（52×52dp）的诗歌封面均带极细浅描边（`borderWidth: 1, borderColor: c.border`），浅金/浅绿封面在白卡上边界利落清晰。
- C4 桌面端（≥760dp）迷你播放器 42dp 唱片与移动端 36dp 唱片比例协调，不裁剪、不重叠。

### D. 工程与真机视觉验收
- D1 `npm run verify`（含两端的 typecheck、lint、全部单测、Python 测试、内容校验）与 `npm run build:app` 全部通过。
- D2 产出多尺寸离屏总览拼图 `evidence/artwork-matrix.jpg`（展示 12 张 1:1 封面 + 8 张歌单横图 + 3 张兜底图，以及 36dp 圆形唱片与 48dp 方卡实尺模拟）。
- D3 安装 Release APK 至 Android 真机（若设备已连接），完成 plan.md §6 的全部真机截图验收与前后三版对比图 `evidence/compare.png`（旧暗山谷版 vs Codex 版 vs 本次晨曦光晕版），并写明 `evidence/checklist.md`；设备未连接时明确标注待真机验收，绝不冒充已通过。

## 档位
L

（依据：新增确定性美术生成脚本、重映射 126 条 `hymn-cover-assignments.json`、重写 `hymn-artwork.ts` 与多处播放卡片/唱片组件并更新测试，预计改动行数超过 500 行，且为高审美敏感度核心视觉资产重构。）

## 额外排除（可选，传给评审脚本 --exclude，每行一个 glob）
apps/app/assets/hymn-artwork/**/*.jpg
apps/app/assets/playlist-covers/**/*.jpg
apps/app/assets/images/**/*.jpg
.ai-runs/**

## 评审约束（给 reviewer）
- 不评格式、命名风格、import 顺序（lint 已覆盖）；不提纯主观偏好。
- 只报 P0/P1，以及有把握且低风险的 P2；每席最多 8 条；只输出 JSON，不写总结和夸奖。
- 被脚本排除、不在 diff 中的文件（见提示词里的 Excluded 列表）不要评审，除非已纳入文件的问题依赖它们。
- 不建议超出 plan 范围的重构；wont-fix.md 里已拒绝的意见不要再提。
- 增量轮次：先逐条确认上一轮的问题是否已修复，再只看修复 diff 有没有引入新问题。
