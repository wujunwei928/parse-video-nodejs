// src/server/middleware/basic-auth.ts
import type { MiddlewareHandler } from 'hono'
import { sendError } from '../response'
import { ErrCodes } from '../../core/errors'

/**
 * Basic Auth（对齐 Go basicAuthMiddleware）：
 * username/password 同时非空才启用；豁免路径放行。
 */
export function basicAuthMiddleware(
  username: string,
  password: string,
  exemptPaths: Set<string>,
): MiddlewareHandler {
  if (!username || !password) {
    return async (_c, next) => await next()
  }
  return async (c, next) => {
    if (exemptPaths.has(new URL(c.req.url).pathname)) {
      await next()
      return
    }
    const auth = c.req.header('Authorization')
    if (!auth?.startsWith('Basic ')) {
      c.header('WWW-Authenticate', 'Basic realm="parse-video"')
      return sendError(c, 401, ErrCodes.Unauthorized, '认证失败')
    }
    const decoded = atob(auth.slice(6))
    const idx = decoded.indexOf(':')
    const u = idx >= 0 ? decoded.slice(0, idx) : decoded
    const p = idx >= 0 ? decoded.slice(idx + 1) : ''
    if (u !== username || p !== password) {
      c.header('WWW-Authenticate', 'Basic realm="parse-video"')
      return sendError(c, 401, ErrCodes.Unauthorized, '认证失败')
    }
    await next()
  }
}
