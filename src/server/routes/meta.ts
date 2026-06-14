// src/server/routes/meta.ts
import { Hono } from 'hono'
import { PLATFORMS } from '../../parsers/registry'
import { sendSuccess } from '../response'
import { getConfig } from '../config'

export const meta = new Hono()

/** 健康检查（对齐 Go healthCheckHandler） */
meta.get('/health', (c) =>
  c.json({ status: 'ok', version: getConfig().version, platforms: PLATFORMS.length }),
)

/** 平台列表（对齐 Go platformsHandler，按 source 排序） */
meta.get('/platforms', (c) => {
  const list = PLATFORMS.map((p) => ({
    source: p.source,
    name: p.name,
    url_parse: p.supportsUrl,
    id_parse: p.supportsId,
  })).sort((a, b) => a.source.localeCompare(b.source))
  return sendSuccess(c, list)
})
