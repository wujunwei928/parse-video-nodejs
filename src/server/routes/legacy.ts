// src/server/routes/legacy.ts
import { Hono } from 'hono'
import { parseVideoShareUrlByRegexp, parseVideoId } from '../../parsers'
import { sendLegacy } from '../response'

export const legacy = new Hono()

/** legacy 按 URL 解析（对齐 Go legacyParseURLHandler） */
legacy.get('/share/url/parse', async (c) => {
  const rawUrl = c.req.query('url') ?? ''
  try {
    const info = await parseVideoShareUrlByRegexp(rawUrl)
    return sendLegacy(c, info, undefined)
  } catch (e) {
    return sendLegacy(c, undefined, e)
  }
})

/** legacy 按 ID 解析（对齐 Go legacyParseIDHandler） */
legacy.get('/id/parse', async (c) => {
  const source = c.req.query('source') ?? ''
  const videoId = c.req.query('video_id') ?? ''
  try {
    const info = await parseVideoId(source, videoId)
    return sendLegacy(c, info, undefined)
  } catch (e) {
    return sendLegacy(c, undefined, e)
  }
})
