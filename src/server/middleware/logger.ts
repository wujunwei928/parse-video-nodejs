// src/server/middleware/logger.ts
import type { MiddlewareHandler } from 'hono'

/** 请求日志中间件（对齐 Go requestLogMiddleware） */
export function loggerMiddleware(): MiddlewareHandler {
  return async (c, next) => {
    const start = Date.now()
    await next()
    const ms = Date.now() - start
    console.log(`${c.req.method} ${new URL(c.req.url).pathname} ${c.res.status} ${ms}ms`)
  }
}
