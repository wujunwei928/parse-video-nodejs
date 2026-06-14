// src/adapters/vercel.ts
/**
 * Vercel Edge 适配器。
 *
 * Vercel Edge Runtime 支持 process.env（Vercel 注入），故启动时一次性 configure。
 * 静态资源：经 build:web 脚本拷到 public/，由 Vercel CDN 直服，
 *           不进 Edge function（性能更好）。
 * 代理：Edge 不支持 undici ProxyAgent，PARSE_VIDEO_PROXY 仅警告不生效。
 *
 * 入口约定：api/[[...route]].ts 重导出本模块的 default（Vercel catch-all 路由）。
 */
import { createApp } from '../server/app'
import { configure } from '../server/config'

// 启动时从 process.env 注入配置
configure(process.env as Record<string, string | undefined>)

if (process.env.PARSE_VIDEO_PROXY) {
  console.warn('[parse-video] Edge 运行时不支持代理，PARSE_VIDEO_PROXY 将被忽略')
}

export default createApp()
