// src/server/routes/v1.ts
import { Hono } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import { matchUrlFromString, ErrCodes, classifyParseError } from '../../core'
import { parseVideoShareUrlByRegexp, parseVideoId, getEntryBySource, PLATFORMS } from '../../parsers'
import { sendSuccess, sendError } from '../response'

export const v1 = new Hono()

/** 域名匹配预验证（对齐 Go matchPlatform，hostname + 后缀匹配，复用 registry 的 PLATFORMS） */
function matchPlatform(rawUrl: string): boolean {
  let host: string
  try {
    host = new URL(rawUrl).hostname.toLowerCase()
  } catch {
    return false
  }
  for (const p of PLATFORMS) {
    for (const d of p.domains) {
      const dl = d.toLowerCase()
      if (host === dl || host.endsWith('.' + dl)) return true
    }
  }
  return false
}

/** 按 URL 解析（对齐 Go v1ParseURLHandler） */
v1.get('/parse', async (c) => {
  const rawUrl = c.req.query('url') ?? ''
  if (!rawUrl) return sendError(c, 400, ErrCodes.MissingParameter, 'url 参数缺失')
  let extracted: string
  try {
    extracted = matchUrlFromString(rawUrl)
  } catch {
    return sendError(c, 400, ErrCodes.UnsupportedURL, '无法从输入中提取有效链接')
  }
  if (!matchPlatform(extracted)) {
    return sendError(c, 400, ErrCodes.UnsupportedURL, '该链接无法识别对应平台')
  }
  try {
    const info = await parseVideoShareUrlByRegexp(rawUrl)
    return sendSuccess(c, info)
  } catch (e) {
    const { status, code } = classifyParseError(e)
    return sendError(c, status as ContentfulStatusCode, code, (e as Error).message)
  }
})

/** 按 source + videoId 解析（对齐 Go v1ParseIDHandler） */
v1.get('/parse/:source/:video_id', async (c) => {
  const source = c.req.param('source')
  const videoId = c.req.param('video_id')
  const entry = getEntryBySource(source)
  if (!entry) return sendError(c, 400, ErrCodes.UnsupportedSource, `未知的平台: ${source}`)
  if (!entry.supportsId)
    return sendError(c, 400, ErrCodes.IDParseNotSupported, '该平台暂不支持视频 ID 解析')
  try {
    const info = await parseVideoId(source, videoId)
    return sendSuccess(c, info)
  } catch (e) {
    const { status, code } = classifyParseError(e)
    return sendError(c, status as ContentfulStatusCode, code, (e as Error).message)
  }
})
