// src/adapters/node.ts
/**
 * Node 适配器（基于 @hono/node-server）。
 *
 * 职责：
 *   1. 从 process.env 注入配置（configure）
 *   2. 代理注入：仅 Node 运行时启用。采用 per-request dispatcher 方案（02 方案 A），
 *      通过 setDispatcherFactory 注入 undici ProxyAgent，由 core/http.ts 的 ky/fetch
 *      调用透传 `{ dispatcher }` 选项。已验证 ky 的 findUnknownOptions 会把未知选项
 *      原样传给底层 fetch，undici fetch 识别并使用 dispatcher 选项。
 *      Edge 运行时（CF/Vercel）不注入，降级为直连。
 *   3. 静态资源：/static/* 由 serveStatic 提供；根路径 / 返回 src/web/index.html
 *   4. 监听端口（默认 8080，可用 PORT 环境变量覆盖）
 */
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { configure, getConfig } from '../server/config'
import { setDispatcherFactory } from '../core/http'
import { createApp } from '../server/app'

const __dirname = dirname(fileURLToPath(import.meta.url))

// 1. 注入 env（Node 启动时一次性读取 process.env）
configure(process.env as Record<string, string | undefined>)

// 2. 代理注入（仅 Node 生效）
const proxy = getConfig().proxy
if (proxy) {
  // 动态 import undici，避免 Edge 运行时（CF/Vercel）误打包
  const { ProxyAgent } = await import('undici')
  // per-request dispatcher：core/http.ts 每次请求从 factory 取新实例透传给 ky/fetch
  setDispatcherFactory({ getDispatcher: () => new ProxyAgent(proxy) })
  console.log(`[parse-video] 已启用代理: ${proxy}`)
}

// 3. 组装 app + 静态资源
const app = createApp()

// 静态资源：/static/css/x.css → src/web/static/css/x.css
// root 相对进程 cwd（开发时为项目根）
app.use('/static/*', serveStatic({ root: './src/web' }))

// Web UI 根路径：返回 src/web/index.html
app.get('/', async (c) => {
  const html = await readFile(join(__dirname, '..', 'web', 'index.html'), 'utf-8')
  return c.html(html)
})

// 4. 启动
const port = Number(process.env.PORT ?? 8080)
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`[parse-video] Node 服务启动，监听 http://localhost:${info.port}`)
})
