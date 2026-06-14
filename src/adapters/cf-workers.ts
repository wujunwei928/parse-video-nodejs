// src/adapters/cf-workers.ts
/// <reference types="@cloudflare/workers-types" />
/**
 * Cloudflare Workers 适配器。
 *
 * 关键差异（vs Node）：CF Workers 的 env（含 secrets 与 ASSETS binding）
 * 只在每次 request 的 fetch(request, env, ctx) 回调里可用，模块加载时拿不到。
 * 因此：
 *   - 不能在模块加载时 configure(env)，必须在 fetch 内 configure
 *   - createApp() 在加载时捕获的是空 cfg 的中间件，故 fetch 内需重新 createApp
 *     以应用真实 env 的配置（username/password/cors）
 *   - 静态资源由 wrangler [assets] binding（ASSETS）服务：
 *       · 已存在的静态文件（/static/*, /favicon 等）由 assets 系统自动服务
 *       · Worker 的 API 路由（/api/*, /video/*）不在 assets 目录，fall through 到 Worker
 *       · notFound 兜底（如根路径 /）转 ASSETS.fetch，返回 index.html
 *   - 代理：Edge 运行时不支持 undici ProxyAgent，PARSE_VIDEO_PROXY 仅警告不生效
 */
import { createApp } from '../server/app'
import { configure } from '../server/config'

/** Workers 绑定资源（对齐 wrangler.toml 的 [assets] binding） */
export interface Env {
  /** wrangler [assets] binding，服务 src/web 下的静态文件 */
  ASSETS: Fetcher
  PARSE_VIDEO_USERNAME?: string
  PARSE_VIDEO_PASSWORD?: string
  CORS_ORIGINS?: string
  PARSE_VIDEO_PROXY?: string
}

export default {
  /**
   * @param request 本次请求
   * @param env     Workers 环境（secrets + bindings），每次请求才到达
   */
  async fetch(request: Request, env: Env): Promise<Response> {
    // 1. 注入本次请求的 env（每次重新 configure，覆盖上次）
    configure({
      PARSE_VIDEO_USERNAME: env.PARSE_VIDEO_USERNAME,
      PARSE_VIDEO_PASSWORD: env.PARSE_VIDEO_PASSWORD,
      CORS_ORIGINS: env.CORS_ORIGINS,
      PARSE_VIDEO_PROXY: env.PARSE_VIDEO_PROXY,
    })

    // Edge 不支持代理，给出明确降级提示
    if (env.PARSE_VIDEO_PROXY) {
      console.warn('[parse-video] Edge 运行时不支持代理，PARSE_VIDEO_PROXY 将被忽略')
    }

    // 2. 用真实 env 重新构造 app（中间件才能读到正确的 username/password/cors）
    //    Bindings 泛型让 c.env 在 notFound 里可访问 ASSETS
    const app = createApp<{ Bindings: Env }>()

    // 3. notFound 兜底：非 API 请求（如根路径 /）转 ASSETS binding 返回 index.html
    //    API 路由（/api/*, /video/*）已在 createApp 内注册，命中后不会走到这里
    app.notFound((c) => c.env.ASSETS.fetch(c.req.raw))

    // 4. 处理本次请求（env 作为第二参数 Bindings，让 c.env.ASSETS 可访问）
    return app.fetch(request, env)
  },
}
