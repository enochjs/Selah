# Selah 诗歌独立封面体系（Sunlit Impressionist Oil & Gouache · 印象派日光油画）

本目录存放 Selah 诗歌模块的 **12 张 1:1 独立主题封面**（`640×640`，JPEG q=88），采用高明度**印象派日光油画 / 亚麻厚涂水粉**视觉语言（莫奈 / 索罗亚式晨光笔触），与每日经文自然实拍摄影（`assets/daily-artwork/`）形成「画 × 影」双层次：每日经文静谧克制，诗歌与歌单温暖明亮、富有画意与唱片质感。

同一套管线脚本同时输出：
- 8 张 1.55:1 平台歌单横版封面：`apps/app/assets/playlist-covers/*.jpg`（`930×600`，JPEG q=86）
- 3 张默认兜底封面：`apps/app/assets/images/{morning,mountains,quiet-lake}.jpg`（`900×600`，JPEG q=86）

原始高清画作底稿归档于 `storage/imports/hymn-artwork/2026-12-06/`（git 忽略）。

## 12 张诗歌主题封面对照表

| ID | 中文名 | 画面意象与日光色调 | 适用主题 |
|---|---|---|---|
| `morning-star` | 晨星破晓 | 香槟金晨光破云照耀平静水面与鼠尾草白花草甸 | 《主如明亮晨星》、盼望、破晓、黎明 |
| `sunrise-praise` | 朝霞颂赞 | 杏桃与暖玫瑰金朝霞光芒洒满阳光起伏花坡 | 赞美、哈利路亚、欢庆、颂扬 |
| `spring-sprout` | 春芽新生 | 晨光穿透嫩橄榄绿枝叶与洁白春蕾 | 新生、更新、陶造、生命力 |
| `still-waters` | 静水安息 | 淡天青平静湖面映照暖白云影与金色碎波 | 《安静》、安慰、安息、内在平静 |
| `golden-wheat` | 恩典麦浪 | 暖金麦田随晨风起伏，点缀细碎白花与淡蓝晴空 | 感恩、恩典、丰盛、供应 |
| `olive-peace` | 橄榄平安 | 地中海银灰鼠尾草橄榄林与暖白山坡晨光 | 平安、稳妥、饶恕、和睦 |
| `morning-light` | 圣光引领 | 晴空淡蓝云海间倾泻而下的柔和香槟金晨光束 | 圣灵运行、眼光、真理、开启引领 |
| `mountain-hope` | 仰望晴山 | 淡蓝紫雪岭沐浴杏金晨霞与阳光野花坡 | 仰望、坚固磐石、力量、得胜 |
| `meadow-breeze` | 青草溪畔 | 阳光翠绿草坡、毛茛野花与澄澈浅溪 | 牧养、青草地、喜乐、信赖 |
| `warm-grace` | 暖霞救恩 | 温柔玫瑰珊瑚与香槟金朝霞笼罩花海山谷 | 救恩、宝血、舍己、深爱 |
| `clear-path` | 光明同行 | 暖沙小径穿过鼠尾草绿丘蜿蜒通向金色地平线 | 跟随、委身、人生路、使命前行 |
| `gentle-bloom` | 向阳花开 | 粉杏与乳白春花枝条在淡蓝晨空下舒展盛放 | 祝福、同行、慈爱、团契、亲密 |

## 明度校验与重新派生命令

`tools/assets/generate-hymn-artwork.mjs` 对全部 23 张产物执行感知亮度硬门槛校验（均值 ∈ `[178, 236]`，亮度 `< 60` 暗像素 `0%`，亮度 `> 252` 纯白死曝 `< 35%`）：

```bash
node tools/assets/generate-hymn-artwork.mjs
# 同时生成多尺寸预览矩阵：
node tools/assets/generate-hymn-artwork.mjs --matrix .ai-runs/20261206-hymn-artwork-luminous-reset/evidence/artwork-matrix.jpg
```
