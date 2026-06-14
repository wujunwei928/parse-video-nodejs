// src/server/response.ts
import type { Context } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'

/** v1 成功：{ status:"success", data } （对齐 Go sendSuccess） */
export function sendSuccess(c: Context, data: unknown, status: ContentfulStatusCode = 200) {
  return c.json({ status: 'success', data }, status)
}

/** v1 错误：{ status:"error", error:{code,message} } （对齐 Go sendError） */
export function sendError(
  c: Context,
  httpStatus: ContentfulStatusCode,
  code: string,
  message: string,
) {
  return c.json({ status: 'error', error: { code, message } }, httpStatus)
}

/** legacy：{ code:200|201, msg, data } （对齐 Go sendLegacyResponse） */
export function sendLegacy(c: Context, data: unknown, err: unknown) {
  if (err) {
    return c.json({ code: 201, msg: (err as Error)?.message ?? String(err) })
  }
  return c.json({ code: 200, msg: '解析成功', data })
}
