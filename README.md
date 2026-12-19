# X Browse History

一个轻量、纯本地、纯 DOM 驱动的 Chrome 扩展，专门用于记录和检索你**浏览过的 X (Twitter) 帖子历史**。

其 DOM 读取核心抽取并重构自 [`mu-zi-lee/thattweet-vite`](https://github.com/mu-zi-lee/thattweet-vite) 的 DOM Reader（`domExtractor.ts` / `observer.ts`），去除了 GraphQL API 拦截、AI/RAG、3D 图谱等重型模块，并针对 **2026 年新版 X 页面 DOM 结构与视觉样式** 做了全面适配。

## 核心特性

- **纯 DOM + 视口停留判定（IntersectionObserver）**：不再把虚拟列表缓冲里“没滑到过”的推文也一股脑存下来，仅记录真正进入视口并停留超过阈值（默认 600ms）的帖子，同时统计**浏览次数**、**累计停留时长**与**来源页面**（主页 / 详情 / 用户主页 / 搜索 / 书签等）。
- **完整浏览历史时间线**：按「今天 / 昨天 / N 天前 / 日期」自动分组，支持全文搜索、`@handle` 作者筛选、时间范围、来源筛选、按最近浏览/回看次数/停留时长/发帖时间排序、星标收藏、图片灯箱、JSON/Markdown 导出与导入。
- **弹窗速查（Popup）**：实时显示今日/累计浏览条数，支持暂停/恢复记录、快速搜索最近浏览过的帖子并一键跳回原帖。
- **零网络上报**：所有历史记录保存在本地 IndexedDB（Dexie）。

## 针对 2026 X 页面 DOM 与样式的实测适配

通过 Chrome DevTools 实测 2026 年 `x.com` 主页与帖子详情页，发现并修复了旧版 DOM Reader 的多处问题：

| 项目 | 2026 X 实际变化 / 旧版问题 | 本项目适配方案 |
|---|---|---|
| 推文链接与 ID | 详情页/多图帖首个 `a[href*="/status/"]` 常为 `/photo/1`，旧版直接 `break` 导致 URL 错误 | 优先取包裹 `<time>` 的链接并规范化为 `https://x.com/<handle>/status/<id>` |
| 发帖时间 | 旧版写死 `createdAt: Date.now()` | 直接读取 `<time datetime="...">` 精确发帖时间戳 |
| 互动数标签 | 中文版已改为 `10 次转帖。转帖`、`92 喜欢次数。喜欢`、`168 书签。加入书签`、`2.7万 查看`；主页推文操作栏已移除查看数，替换为 **Grok 操作** | 支持中英文新标签、`unlike`/`unretweet`/`removeBookmark` 已互动状态，以及 `K/M/B/万/亿` 单位换算 |
| 多图轮播 | 2026 X 多图改用 `ScrollSnap-SwipeableList` 轮播，图片常带 `name=small/medium/900x900` | 兼容 `ScrollSnap-SwipeableList` 抓取并统一升级为 `name=large` 高清图 |
| 广告识别 | 2026 主页广告移除了 `placementTracking` 和 `<time>`，仅在头部渲染 `广告` / `Ad` / `推广` 文本；旧版全局扫 `span` 会误伤正文含“广告”的正常推文 | 排除 `tweetText` / `User-Name` / `card.wrapper` 后精确匹配头部广告标识 |
| 沉浸式翻译冲突 | 开启沉浸式翻译后，译文 `<font class="immersive-translate-target-wrapper">` 注入在 `tweetText` 内部导致正文重复污染 | 克隆节点剔除翻译层后再提取正文，同时保留内联 Emoji `<img alt="...">` |
| 引用推文混淆 | 旧版未区分主推文与内嵌引用推文的 `User-Name` / `tweetText` / 媒体 | 识别并隔离引用容器，单独结构化保存 `quotedTweet` |
| 2026 页面样式 | X 2026 右下角新增 **Grok + 聊天** 双悬浮按钮，与旧版 `bottom-4 right-4` 浮标重叠；浅色模式下 `2px` 蓝色外框过重 | 状态胶囊移至**左下角**并自适应 `html[data-theme="light|dim|dark"]`；已记录推文改为克制的左侧 `3px` 细蓝条提示（可关闭） |

## 开发与安装

```bash
npm install
npm test
npm run build
```

构建产物位于 `dist_chrome/`：
1. 打开 Chrome 访问 `chrome://extensions`
2. 开启右上角「开发者模式」
3. 点击「加载已解压的扩展程序」，选择 `dist_chrome` 文件夹
4. 打开 `https://x.com` 正常浏览，点击左下角胶囊或扩展图标即可查看浏览历史

## 致谢

DOM 提取思路参考自 [`mu-zi-lee/thattweet-vite`](https://github.com/mu-zi-lee/thattweet-vite)（MIT License）。
