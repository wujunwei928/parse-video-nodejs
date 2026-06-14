// src/server/middleware/cors.ts
import type { MiddlewareHandler } from 'hono'

/** 解析逗号分隔的 origins 列表 */
function parseOrigins(s: string): string[] {
  return s
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
}

/** CORS 中间件（对齐 Go corsMiddleware：Allow-Methods GET,OPTIONS；origins 逗号分隔，默认 *） */
export function corsMiddleware(allowedOrigins: string): MiddlewareHandler {
  const origins = parseOrigins(allowedOrigins)
  const allowAll = origins.length === 1 && origins[0] === '*'
  return async (c, next) => {
    const origin = c.req.header('Origin') ?? ''
    if (allowAll) {
      c.header('Access-Control-Allow-Origin', '*')
    } else if (origin && origins.includes(origin)) {
      c.header('Access-Control-Allow-Origin', origin)
    }
    c.header('Access-Control-Allow-Methods', 'GET, OPTIONS')
    c.header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    if (c.req.method === 'OPTIONS') {
      return c.body(null, 204)
    }
    await next()
  }
}
