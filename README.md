# Safari 博物志 · 小红书小工具版（150 物种离线 H5）

将微信小程序 `SafariFieldGuide` 完整转化为符合小红书小工具规范的离线静态 H5 包，直接上传 `safari-field-guide-xhs.zip` 即可提审。

## 目录结构

```
safari-field-guide-xhs/
├── safari-field-guide-xhs.zip   # 待上传小红书创服平台的最终离线包（根目录直含 index.html）
├── dist/                        # 构建产物（与 ZIP 内容一致，可用于 redapp dev 本地模拟器）
├── src/                         # H5 源码（ES2017 经典脚本 + Chrome 61 基线 CSS）
│   ├── index.html               # 首屏静态直出入口（零内联脚本/事件/外链）
│   ├── styles/app.css           # 现代博物志样式（零 flex gap / aspect-ratio / dvh）
│   └── js/                      # env.js / store.js / audio.js / poster.js / ui-*.js / app.js
├── publish/                     # 发布资料清单与合规素材
│   ├── icon_512x512.jpg         # 图标：512×512（1:1 JPEG，50 KiB ≤ 5 MiB）
│   ├── cover_900x1200.jpg       # 封面：900×1200（3:4 JPEG，176.1 KiB ≤ 10 MiB）
│   └── publish_meta.json        # 名称/简介字数校验、版本号、ZIP 大小与 MD5
└── build.mjs                    # 一键重编译与合规审计脚本（复用主仓库 TypeScript）
```

## 与微信小程序共享单一数据源

`build.mjs` 默认直接读取并转译平级小程序仓库 `../SafariFieldGuide/miniprogram/data/part_01..05*.ts`、`../SafariFieldGuide/miniprogram/constants/safari.ts`、`parks.ts` 与 `lookalikes.ts`（也可通过环境变量 `SAFARI_MP_ROOT` 指定小程序仓库根目录），并复用 `miniprogram/` 中的 150 套双尺寸图片、5 枚 Big 5 铜版徽章与 300 条双语发音 MP3 进行增量转码（WebP + 24 kbps 裁剪静音 MP3），避免双端数据漂移。

### 重新构建

```powershell
node d:\Project\safari-field-guide-xhs\build.mjs
```

构建脚本自动执行以下硬门禁（任一失败即中断）：
1. **ES2017 / Chrome 61 AST 检查**：严禁 `import`/`export`、`?.`、`??`、对象 spread、`replaceAll` 等；
2. **容器 CSP 与禁用能力扫描**：严禁内联脚本、行内事件、`fetch`/`XHR`/`localStorage`/`indexedDB`/定位/剪贴板/外链等；
3. **Chrome 61 CSS 兼容扫描**：严禁 `gap`、`inset`、`aspect-ratio`、`clamp()`、`dvh`、`:has()`、`color-mix()` 等；
4. **全量资源完整性校验**：校验全部 150 张缩略图、150 张高清 Hero、5 枚 Big 5 徽章、300 条双语音频；
5. **根目录 ZIP 打包校验**：`index.html` 位于 ZIP 根目录，无嵌套外层文件夹、无 `.map`/`.DS_Store`。

## 核心端能力适配（遵循 `references/js-api.md` 本地基线）

- **数据持久化**：仅通过 `window.xhs.miniTool.setStorage` / `getStorage`（客户端 **9.46+**）与文件系统 `writeFile` / `appendFile` / `unlink`（客户端 **9.49+**，`miniToolEnv.userDataPath`）保存打卡记录和压缩照片，绝不使用 `localStorage` / `indexedDB` / Cookie。
- **双语离线发音**：单一 `HTMLAudioElement` 懒加载 `assets/audio/*.mp3`（播放失败自动降级为斯语重音跟读卡弹窗；切页/切后台立即释放）。
- **Canvas 2D 博物卡与护照海报分享**：支持一键生成 3:4 高清卡片并调用 `writeTempFile` + `postNote` 发笔记，或调用 `saveImageToPhotosAlbum` 保存相册；对 `is_sensitive_poaching` 高敏物种（黑犀/白犀/穿山甲/野犬/象类等）自动隐藏海报保护区坐标。
- **安全区与关闭挽留**：支持 `getWindowInfo` 读取宿主安全区避让胶囊；打卡弹窗含未保存输入时按客户端 **9.53.3+** 探测调用 `setCloseRetentionEnabled(true)`，关闭/提交后自动恢复 `false`。

## 发布资料与上限核验

| 字段 | 建议值 | 校验 |
| --- | --- | --- |
| 名称 `appName` | `非洲Safari图鉴` | `10 / 14` 字符 |
| 简介 `slogan` | `非洲150物种双语图鉴打卡` | `13 / 14` 字符 |
| 版本 `version` | `1.0.0` | 三段整数合规 |
| 图标 | `publish/icon_512x512.jpg` | `512×512`（1:1），`50 KiB` ≤ 5 MiB |
| 封面 | `publish/cover_900x1200.jpg` | `900×1200`（3:4），`176.1 KiB` ≤ 10 MiB |
| 代码包 | `safari-field-guide-xhs.zip` | `5.57 MiB`（`5,841,836 B`）≤ 10 MiB，解压 `5.81 MiB` ≤ 30 MiB |
| 权限 | `authorizations: []`（不需要额外权限） | 纯离线浏览与用户主动触发能力 |

## 上线前必须由你亲自完成的验证（重要）

> 因当前执行环境无法直连 `https://miniapp-sandbox.xiaohongshu.com/minitool/doc`（SSL/TLS EOF），本次基于随包快照 `js-api.md` 保守实现；按规范未自动登录或上传至创服平台。

1. **重新核对在线文档**：在可访问网络下打开 [小工具在线文档](https://miniapp-sandbox.xiaohongshu.com/minitool/doc) 复核 `postNote` / `Storage` / `文件系统` / `mp3` 白名单与最新客户端要求。
2. **创服平台模拟器完整验证**：将 `safari-field-guide-xhs.zip` 上传至小红书创服平台，先在平台模拟器跑通图鉴搜索/保护区筛选/详情 3 页签/易混对比/双语发音/打卡/集邮画册与时间线/分享博物卡。
3. **Android 真机扫码验证**：重点检查音频播放、相册选图压缩、打卡重启持久化、发笔记/保存相册、安全区与软键盘遮挡。
4. **iOS 真机扫码验证**：重点检查灵动岛避让、音频首次手势解锁播放、WebP 渲染、Canvas 2D 海报导出与 `env(safe-area-inset-*)`。
5. **可选 CLI 本地工作台调试**（需 Node 20+ 与网络拉取模拟器包）：
   ```powershell
   redapp dev --dir "d:\Project\safari-field-guide-xhs\dist" --agent
   ```
   > 提醒：本地 `dev` 工作台与普通浏览器测试均不可替代**创服平台模拟器、Android 真机扫码与 iOS 真机扫码**验证。

## 兼容与性能实测状态声明

- 静态规范检查、ES2017 AST 校验、Chrome 61 CSS 规则扫描、官方 `audit_artifact.py` 与 `audit_artifact.mjs` 均已通过（ZIP `5.57 MiB`，超过 2 MiB 建议值为正常 150 物种全离线高清图音合集所致，远低于 10 MiB 上传硬上限）。
- **Android 8.1 / Chrome 61 真机 CSS/JS 兼容性未实测**；**真机运行帧率与冷启动耗时未实测**。
