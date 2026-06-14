# 05 · 部署适配 + Web UI + fixture 采集

> **For agentic workers:** REQUIRED SUB-SKILL: 用 `superpowers:subagent-driven-development` 或 `superpowers:executing-plans` 执行。步骤用 `- [ ]` 跟踪。

**Goal:** 搬迁 Web UI、实现三平台 adapter（Node/CF/Vercel）、配置部署文件、提供 fixture 采集脚本。完成后三平台均可本地启动（解析能力待 06 接入首批平台）。

**Architecture:** 三 adapter 共用 `src/server/app.ts` 的 `app` 单例；差异仅在静态资源服务方式、env 来源、代理注入。Web UI 原样搬迁自 Go 项目 `templates/` + `static/`。

**Tech Stack:** @hono/node-server · Cloudflare Workers · Vercel Edge · wrangler

**依赖:** 04 完成

---

### Task 1: 搬迁 Web UI 静态资源

**Files:**
- Create: `src/web/index.html`（复制自 `/code/parse-video/templates/index.html`）
- Create: `src/web/static/**`（复制自 `/code/parse-video/static/`）

- [ ] **Step 1: 复制静态资源**

```bash
cd /code/parse-video-nodejs
cp /code/parse-video/templates/index.html src/web/index.html
cp -r /code/parse-video/static src/web/static
```

- [ ] **Step 2: 检查并修复 index.html 的 go template 语法**

打开 `src/web/index.html`，查找 `{{` 开头的 go template 占位（如 `{{.title}}`）。若有，替换为静态字符串：

```
{{.title}}  →  github.com/wujunwei928/parse-video Demo
```

（即把所有 `{{...}}` 替换为 Go 版 serve.go 里传入的对应字面值。）

- [ ] **Step 3: 检查前端 JS 的 API 路径**

```bash
grep -n "fetch\|/video/\|/api/" src/web/static/js/parse.js
```

确认 `parse.js` 调用的接口路径。Go 版前端调用 legacy 接口 `/video/share/url/parse`（已在 04 实现）。若路径不一致，**保持前端原样不动**（确保与 Go 版前端行为一致）。

- [ ] **Step 4: 提交**

```bash
git add src/web/
git commit -m "feat(web): migrate static UI from Go templates/static"
```

---

### Task 2: fixture 采集脚本

**Files:**
- Create: `scripts/fetch-fixtures.ts`

- [ ] **Step 1: 写采集脚本**

```ts
// scripts/fetch-fixtures.ts
/**
 * 本地采集真实页面快照到 test/fixtures/，供 parser 单测 mock fetch 使用。
 * 用法：pnpm tsx scripts/fetch-fixtures.ts <source> <url>
 * 例：pnpm tsx scripts/fetch-fixtures.ts douyin "https://v.douyin.com/xxxxx"
 * 注意：本脚本会发起真实网络请求，仅在本地手动运行，不进 CI。
 */
import { writeFileSync } from 'node:fs'

const [source, url] = process.argv.slice(2)
if (!source || !url) {
  console.error('用法: pnpm tsx scripts/fetch-fixtures.ts <source> <url>')
  process.exit(1)
}

const res = await fetch(url, {
  headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)' },
})
const body = await res.text()
const ext = body.trimStart().startsWith('<') ? 'html' : 'json'
const file = `test/fixtures/${source}.${ext}`
writeFileSync(file, body)
console.log(`已保存 ${file}（${body.length} 字节，最终 URL: ${res.url}）`)
```

- [ ] **Step 2: 提交**

```bash
git add scripts/fetch-fixtures.ts
git commit -m "chore: add fixture fetch script"
```

---

### Task 3: Node adapter（含代理注入）

**Files:**
- Create: `src/adapters/node.ts`

- [ ] **Step 1: 写实现**

```ts
// src/adapters/node.ts
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { configure, getConfig } from '../server/config'
import { setDispatcherFactory } from '../core/http'
import { createApp } from '../server/app'

const __dirname = dirname(fileURLToPath(import.meta.url))

// 1. 注入 env
configure(process.env as Record<string, string | undefined>)

// 2. 代理注入（仅 Node 生效）
const proxy = getConfig().proxy
if (proxy) {
  const { ProxyAgent } = await import('undici')
  setDispatcherFactory({ getDispatcher: () => new ProxyAgent(proxy) })
  console.log(`[parse-video] 已启用代理: ${proxy}`)
}

// 3. 组装 app + 静态资源
const app = createApp()

// 静态资源
app.use('/static/*', serveStatic({ root: './src/web' }))

// Web UI 根路径
app.get('/', async (c) => {
  const html = await readFile(join(__dirname, '..', 'web', 'index.html'), 'utf-8')
  return c.html(html)
})

// 4. 启动
const port = Number(process.env.PORT ?? 8080)
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`[parse-video] Node 服务启动，监听 http://localhost:${info.port}`)
})
```

- [ ] **Step 2: 本地启动验证**

```bash
pnpm dev
# 另开终端：
curl http://localhost:8080/api/v1/health
```

Expected: 返回 `{"status":"ok","version":"0.1.0","platforms":26}`。

```bash
curl http://localhost:8080/api/v1/platforms | head -c 200
```

Expected: 返回平台列表 JSON。

```bash
curl -I http://localhost:8080/
```

Expected: 200，Content-Type text/html。

- [ ] **Step 3: 提交**

```bash
git add src/adapters/node.ts
git commit -m "feat(adapter): add node adapter with proxy injection and static serving"
```

---

### Task 4: Cloudflare Workers adapter

**Files:**
- Create: `src/adapters/cf-workers.ts`
- Create: `wrangler.toml`

- [ ] **Step 1: 写 adapter**

```ts
// src/adapters/cf-workers.ts
/// <reference types="@cloudflare/workers-types" />
import { createApp } from '../server/app'
import { configure, getConfig } from '../server/config'

export interface Env {
  ASSETS: Fetcher // wrangler assets binding
  PARSE_VIDEO_USERNAME?: string
  PARSE_VIDEO_PASSWORD?: string
  CORS_ORIGINS?: string
  PARSE_VIDEO_PROXY?: string
}

const app = createApp()

// 静态资源（assets binding 直服 / 与 /static/）
app.get('*', async (c) => {
  return c.env.ASSETS.fetch(c.req.raw)
})

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    configure({
      PARSE_VIDEO_USERNAME: env.PARSE_VIDEO_USERNAME,
      PARSE_VIDEO_PASSWORD: env.PARSE_VIDEO_PASSWORD,
      CORS_ORIGINS: env.CORS_ORIGINS,
      PARSE_VIDEO_PROXY: env.PARSE_VIDEO_PROXY,
    })
    if (env.PARSE_VIDEO_PROXY) {
      console.warn('[parse-video] Edge 运行时不支持代理，PARSE_VIDEO_PROXY 将被忽略')
    }
    // createApp 在模块加载时已用空 env 构造，这里需重新构造以应用真实 env
    const liveApp = createApp()
    liveApp.get('*', async (c) => c.env.ASSETS.fetch(c.req.raw))
    return liveApp.fetch(request, env)
  },
}
```

> 说明：CF Workers 每次 request 才拿到 env，故在 `fetch` 内 `configure(env)` 后**重新构造 app**。模块级 `app` 仅占位。这是 CF 与 Node（启动时一次性 configure）的差异点。

- [ ] **Step 2: 写 wrangler.toml**

```toml
name = "parse-video"
main = "src/adapters/cf-workers.ts"
compatibility_date = "2025-01-01"
compatibility_flags = ["nodejs_compat"]

[assets]
directory = "./src/web"
binding = "ASSETS"
```

- [ ] **Step 3: 本地 Workers 验证**

```bash
pnpm deploy:cf:dev
# 另开终端：
curl http://localhost:8787/api/v1/health
```

Expected: 返回 health JSON。

- [ ] **Step 4: 提交**

```bash
git add src/adapters/cf-workers.ts wrangler.toml
git commit -m "feat(adapter): add cloudflare workers adapter with assets binding"
```

---

### Task 5: Vercel adapter

**Files:**
- Create: `src/adapters/vercel.ts`
- Create: `api/[[...route]].ts`
- Create: `vercel.json`

- [ ] **Step 1: 写 vercel adapter**

```ts
// src/adapters/vercel.ts
import { createApp } from '../server/app'
import { configure } from '../server/config'

// Vercel Edge 支持 process.env
configure(process.env as Record<string, string | undefined>)

if (process.env.PARSE_VIDEO_PROXY) {
  console.warn('[parse-video] Edge 运行时不支持代理，PARSE_VIDEO_PROXY 将被忽略')
}

export default createApp()
```

- [ ] **Step 2: 写 Vercel 入口（约定位置）**

```ts
// api/[[...route]].ts
// Vercel 约定：api/ 下的文件作为 Edge function。重导出 adapter 的 app。
export { default } from '../src/adapters/vercel'
```

- [ ] **Step 3: 写 vercel.json + 构建脚本（静态资源拷到 public/）**

```json
// vercel.json
{
  "buildCommand": "pnpm build:web",
  "functions": {
    "api/[[...route]].ts": {
      "runtime": "@vercel/edge"
    }
  }
}
```

在 `package.json` 的 `scripts` 增加一项（手动编辑 package.json）：

```json
"build:web": "node -e \"require('fs').cpSync('src/web','public',{recursive:true})\""
```

> 静态资源经 `build:web` 拷到 `public/`，由 Vercel CDN 直服，不进 Edge function。

- [ ] **Step 4: 类型检查 + 提交**

```bash
pnpm typecheck
git add src/adapters/vercel.ts api/ vercel.json package.json
git commit -m "feat(adapter): add vercel edge adapter with public static serving"
```

---

### Task 6: 三平台回归

- [ ] **Step 1: Node 回归**

```bash
pnpm dev &
sleep 2
curl -s http://localhost:8080/api/v1/health
curl -s http://localhost:8080/api/v1/platforms | head -c 100
kill %1
```

- [ ] **Step 2: CF Workers 回归**

```bash
pnpm deploy:cf:dev &
sleep 4
curl -s http://localhost:8787/api/v1/health
kill %1
```

- [ ] **Step 3: 全量测试**

```bash
pnpm test
pnpm typecheck
pnpm lint
```

Expected: 全绿。

- [ ] **Step 4: 提交收尾**

```bash
git add -A
git commit -m "chore: verify three-platform deployment"
```

---

✅ **05 完成标志**：Web UI 搬迁完成；Node / CF Workers / Vercel 三 adapter 就绪，本地启动后 `/api/v1/health`、`/api/v1/platforms`、`/`（Web UI）均可访问；全量测试通过。

> 注意：此时解析（`/api/v1/parse`）会因无平台 parser 注册而返回错误——这是预期的，06 接入首批平台后即生效。
