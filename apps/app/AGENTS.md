# App rules

本目录是独立 Expo / React Native 客户端，包名 `@selah/app`。

- 采用按功能组织的 Clean Architecture：`app/` 仅路由，`features/` 放 UI 和用例编排，`domain/` 放纯 TypeScript 模型和业务规则，`data/` 放数据适配器，`state/` 放状态，`shared/` 仅通用界面基础设施。
- 依赖指向领域：domain 不导入 React、Expo、存储、HTTP 或页面；通过 AudioPort 等边界接口隔离平台能力。
- 跨端差异通过 `.native` / `.web` 或明确适配器隔离，避免在领域层判断平台。
- 离线内容从 `@selah/content/*.json` 导入；不得复制数据集、导入服务端源代码或读 `storage/`。
- 离线音频由 `features/downloads` 编排，纯领域下载队列经 `OfflinePort` 访问平台存储；服务端清单提供真实文件大小、SHA-256 和录音快照。每章仅下载并校验整章 MP3，随章保存经节起止时间快照；单节循环使用原生区间播放，不依赖切片文件。旧切片与下载记录须可恢复，播放统一优先解析本地资源，连续朗读不能逐节重载播放器。
- 原生端 MP3 和下载索引放文档目录，索引分记录原子替换，避免 AsyncStorage 容量限制；Web 使用 CacheStorage。下载队列独立于阅读、生词本、收藏存储，重启保留已完成文件和暂停任务；删除音频不得删除学习资料。新增资源解析或缓存逻辑须覆盖损坏、缺失、暂停续传及重启恢复。
- 一级导航固定为首页、圣经、聆听、我的：`/` 是包含继续阅读入口的首页，完整经文仅在 `/bible`；`/me` 聚合词汇、经文收藏、下载、设置与关于版权入口；首页继续阅读下方常驻我的词汇卡片，显示收藏与待复习数量。`/vocabulary` 和 `/review` 为二级页面，内部切换生词本与回顾；这些页面与 `/downloads`、`/settings`、`/about` 均归属我的导航，点击我的返回聚合页。经文搜索入口设在首页，当前播放入口保留在适用页面，语言偏好在设置内调整。所有经文跳转均进入 `/bible`，继续阅读不得重置已保存的书卷、章、节；切换页面不得重建全局播放器。
- 设置入口统一使用齿轮图标和“设置 / Settings”名称，当前页提供选中态；不使用品牌首字母或头像外观表示设置。
- 完整底部播放器仅在 `/music` 显示。圣经页节号以行首小上标显示，不为节号或操作预留右侧栏。手机阅读时上下栏隐藏后，轻点任意经节选中该节并显示上下栏；上下栏显示时，点另一节只更新选中目标，点已选中节收起上下栏。桌面保持工具栏常显。滚动、自动连续朗读及自然切节均不改变上下栏显隐；手机上下栏以绝对定位覆盖正文，显隐不得改变正文视口、内容留白、安全区或滚动偏移，不再使用显隐后的滚动补偿；正文保留固定的章首及章末留白，续读与跟读定位避开顶部工具栏。英文单词轻点沿用选节与显隐规则，长按约半秒只查词，不选节、不改变工具栏或重复目标，松手不补触发轻点，滑动与取消手势不得触发查词；关闭词典恢复原有阅读状态。经节收藏、播放／暂停、朗读方式和设置位于顶部阅读栏，不显示底部经节操作条。非单节循环或暂停时选节不跳播；当前章正在单节循环朗读时，轻点其他可定位经节自动切换单节循环目标并立即播放，轻点当前循环节不重播；点播放从选中节按已保存的经文朗读方式开始，同一目标暂停后续播保留进度；朗读方式只显示图标，点按按顺序播放、单节播放、循环播放依次切换。顺序播放在原录音结束后自动接到下一章，单节播放循环当前节，循环播放在原录音结束后从本章开头重播。切换方式立即作用于当前朗读，保留进度和暂停状态，尚未开始朗读时仅保存偏好。经文朗读方式与诗歌循环方式分别保存，重启后恢复。缺录或不可定位目标不得覆盖已有播放或循环目标，并保留退出原循环的入口。跟读时顶部操作直接使用播放经节，避免高亮同步造成按钮闪动。阅读设置和聆听页均可调整倍速，播放队列在聆听页调整。其他页面有播放内容时通过右上角入口暂停、续播或返回内容。隐藏界面不得停止或重建播放器；离开阅读页及重启后恢复可见导航。
- 圣经主读语言独立于界面语言，正文按主读语言在上、对照文字在下排列，可隐藏对照文字；朗读统一跟随主读语言，不另设独立朗读语言。偏好保存在本地并兼容旧阅读设置，切换已定位的朗读语言时保留同一经节、暂停状态、倍速和循环模式；无法定位目标语言经节时暂停并提示，不继续播放原语言。
- 圣经阅读页不设置章末操作栏或手动“标记已读”。章节工具栏固定在正文滚动区域外；手机以浅底圆角的书卷／章号分区按钮打开面板，点书名直接选书，点章号直接选章，不显示前后章或下拉箭头，相邻章节通过明确横向滑动切换。桌面保留前后章箭头、下拉图标与左右方向键。移动端圣经页合并为单条阅读栏，由轻点经节控制显隐，不随滚动自动显隐；章节选择器前显示轻量小芽品牌标识，宽度至少 600 时附带小号 selah 字标，窄屏仅显示小芽，不增加栏高；右侧按播放／暂停、朗读方式、当前节收藏、设置排列，播放／暂停沿用歌单按钮样式；齿轮打开阅读设置，窄屏使用底部面板，宽屏居中。面板内直接选择仅中文、仅英文、中文在上或英文在上，可调经文字号、行距和播放速度。内容和排版切换保留当前可见经节和节内偏移。完整设置和经文收藏列表从“我的”进入，桌面保留经文收藏列表直接入口；章节入口始终可达；竖向滚动、点词、选词及弹窗交互不得误触切章，首末章不循环跳转。
- 移动端章节选择采用底部面板，桌面居中显示；点章号时直接显示当前书卷的章号网格并定位当前章，点书名时直接显示书卷列表并定位当前书卷。同一次面板打开期间，旧约、新约分别保留滚动位置，来回切换不得重新居中当前书卷；未访问的另一约从顶部开始。最近访问按书卷与章去重，最多保存六章的实际可见经节和节内偏移，点击后恢复原位置；不得用播放高亮覆盖阅读历史。
- 移动端书卷选择使用连续的平整方格目录，以细线分隔，不给每卷添加独立圆角卡片；文字左对齐，上方为常用简称、下方为完整书卷名，均跟随界面语言，简称使用既有阅读字体。文字组合在格子内上下居中，单行名称不预留空白的第二行，点击区域不得越过列边界；竖向分隔线与当前书卷的选中竖条独立绘制，避免原生端非对称边框漏画。中文常规手机四列，窄屏与英文三列，平板与横屏增加到六至八列，大字体减少列数并允许长名称换行。旧约／新约使用下划线页签，当前书卷使用浅绿底与细竖线高亮；不显示书卷搜索框、额外副标题或章数；章号使用均匀方格。桌面端保留书卷搜索和详细列表。
- 阅读页的书卷与章号只在顶部章节选择器显示一次；朗读和阅读设置放在同一行右侧。经文前仅保留独立主题标题与必要的简短音频能力提示，不重复章名，不展示资源核对流程。
- 首页经文卡片直接读取经文仓储，中英文均显示同一经节的完整正文；引用、收藏和阅读跳转共用同一经节定位，不另行手写节选副本。
- 首页续读采用实际可见经节与节内滚动偏移，独立于选中经节和播放队列持久化；离开阅读页及进入后台前保存，返回时恢复。全局播放器不得修改阅读位置；跟读滚动仅允许在阅读页前台发生，兼容已有本地资料。
- 只允许 `EXPO_PUBLIC_*` 客户端配置，禁止把管理员凭据或服务器路径传入 bundle。
- Release 音频地址通过 `EXPO_PUBLIC_BIBLE_SERVER_URL` 配置，原生预生成与打包必须使用同一地址。HTTP 仅允许该地址的明确主机；使用 HTTPS 时不添加明文例外，禁止全局开放 cleartext traffic。
- 本目录有独立 package.json、tsconfig、lint、test 和 build。修改后在根目录执行 `npm run typecheck --workspace @selah/app`、`npm run lint --workspace @selah/app`、`npm test --workspace @selah/app`；涉及打包、资源或路由时执行 `npm run build:app`。

This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Local builds for physical devices

换机配置、Android 直接安装版和 iPhone 本地签名安装见 [真机打包与换机指南](../../docs/native-device-build.md)。构建后以实际安装包和目标设备的回读结果确认版本、签名与安装状态。

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
