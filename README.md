# parse-video-nodejs

视频去水印解析服务（TypeScript 版），一套代码部署到 Cloudflare Workers / Vercel / Node。

基于 Go 版 [parse-video](https://github.com/wujunwei928/parse-video) 移植，支持 **26 个平台**，HTTP API 行为与原版字节级对齐。

## 特性

- 🎬 **26 平台**：抖音、快手、小红书、B站、微博、西瓜、皮皮虾、微视、火山、最右、梨视频、皮皮搞笑、度小视、虎牙、AcFun、绿洲、美拍、逗拍、全民K歌、六间房、新片场、好看、Twitter、腾讯视频、搜狐视频、央视网
- 🚀 **一套代码多平台**：Cloudflare Workers / Vercel Edge / Node（Hono 多 adapter）
- 🔗 **API 对齐 Go 版**：v1（`/api/v1/*`）+ legacy（`/video/*`）双套路由，字段一致，调用方零改动迁移
- 🛡️ **Basic Auth + CORS** 可选启用
- 🧪 **90 个测试**，全 mock fetch 不触网络

## 开发

```bash
pnpm install
pnpm dev          # 本地 Node 启动（默认 8080，PORT 可改）
pnpm test         # 运行测试
pnpm typecheck    # 类型检查
pnpm lint         # eslint
```

## 环境变量

| 变量 | 作用 | 默认 | Node | CF Workers | Vercel |
|------|------|------|:----:|:----------:|:------:|
| `PARSE_VIDEO_USERNAME` + `PARSE_VIDEO_PASSWORD` | Basic Auth（**同时设置**才启用） | 空=不启用 | ✅ | ✅ | ✅ |
| `CORS_ORIGINS` | 允许的跨域来源（逗号分隔） | `*` | ✅ | ✅ | ✅ |
| `PARSE_VIDEO_PROXY` | HTTP 代理 `http://[user:pass@]host:port` | 空=直连 | ✅ | ❌ | ❌ |
| `PORT` | Node 监听端口 | `8080` | ✅ | — | — |

> `PARSE_VIDEO_PROXY` 在 Edge 运行时（CF/Vercel）**不支持**，设置仅触发降级警告。

## 部署

### Node（推荐用于国内平台）

```bash
# 构建 + 启动
pnpm build
pnpm start
# 或开发模式（tsx 直跑）
pnpm dev

# 自定义端口
PORT=9090 pnpm dev

# 启用 Basic Auth + 代理
PARSE_VIDEO_USERNAME=admin PARSE_VIDEO_PASSWORD=secret \
PARSE_VIDEO_PROXY=http://user:pass@proxy:port \
pnpm start
```

适合 VPS / 云主机 / 容器（Docker / systemd）。**国内平台（抖音/快手/小红书等）建议用国内 IP 部署**，必要时配 `PARSE_VIDEO_PROXY` 走代理出口。

### Cloudflare Workers

```bash
# 1. 登录（浏览器授权）
npx wrangler login

# 2.（可选）改项目名：编辑 wrangler.toml 的 name，避免与他人重名

# 3.（可选）配置 secrets（非敏感的 CORS_ORIGINS 也可写进 wrangler.toml [vars]）
npx wrangler secret put PARSE_VIDEO_USERNAME
npx wrangler secret put PARSE_VIDEO_PASSWORD
npx wrangler secret put CORS_ORIGINS

# 4. 本地预览（默认 8787）
pnpm deploy:cf:dev

# 5. 部署到生产
pnpm deploy:cf
# → https://parse-video.<你的子域>.workers.dev
```

### Vercel

```bash
# 1. 安装 CLI 并登录
npm i -g vercel
vercel login

# 2. 配置环境变量
vercel env add PARSE_VIDEO_USERNAME
vercel env add PARSE_VIDEO_PASSWORD
vercel env add CORS_ORIGINS

# 3. 部署预览 → 生产
vercel
vercel --prod
```

也可 **GitHub 导入**：推送仓库到 GitHub → vercel.com 新建项目导入（`vercel.json` 已配 Edge runtime）→ dashboard 配环境变量 → Deploy。

### ⚠️ Edge 部署的重要限制（部署前必读）

**部署到 Cloudflare / Vercel 前，务必了解**：

1. **国内平台大概率解析失败**：Edge 用的是**海外数据中心 IP**，抖音/快手/小红书等会对数据中心 IP 做风控（返回空数据或拦截页）。
2. **Edge 不支持代理**：`PARSE_VIDEO_PROXY` 在 CF/Vercel 无效（Go 版用代理绕过 IP 风控的方案在 Edge 不可用）。
3. **适用场景**：
   - ✅ 海外平台（Twitter 等）
   - ✅ 无状态 API 网关 / demo 展示
   - ❌ 国内平台稳定解析 → 请用 **Node + 国内 IP** 部署

## API

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/parse?url=<分享链接>` | 解析分享链接（v1） |
| GET | `/api/v1/parse/:source/:video_id` | 按平台 + 视频 ID 解析（v1） |
| GET | `/api/v1/platforms` | 支持平台列表 |
| GET | `/api/v1/health` | 健康检查 |
| GET | `/video/share/url/parse?url=` | legacy 兼容接口 |
| GET | `/video/id/parse?source=&video_id=` | legacy 兼容接口 |
| GET | `/` | Web UI |

响应示例：

```bash
curl 'http://localhost:8080/api/v1/parse?url=<分享链接>'
```

```json
{
  "status": "success",
  "data": {
    "author": { "uid": "...", "name": "...", "avatar": "..." },
    "title": "...",
    "video_url": "https://...",
    "music_url": "https://...",
    "cover_url": "https://...",
    "images": [{ "url": "...", "live_photo_url": "..." }]
  }
}
```

错误响应：`{ "status": "error", "error": { "code": "PARSE_FAILED", "message": "..." } }`

## 文档

- 设计文档：[`docs/superpowers/specs/2026-06-14-parse-video-ts-design.md`](docs/superpowers/specs/2026-06-14-parse-video-ts-design.md)
- 实施计划：[`docs/superpowers/plans/2026-06-14-parse-video-ts/00-INDEX.md`](docs/superpowers/plans/2026-06-14-parse-video-ts/00-INDEX.md)
