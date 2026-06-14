// test/server/routes.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { Hono } from 'hono'
import { v1 } from '../../src/server/routes/v1'
import { legacy } from '../../src/server/routes/legacy'
import { registerParser } from '../../src/parsers/registry'
import type { VideoParseInfo } from '../../src/core/types'

type ErrBody = { status: string; error: { code: string } }
type SuccessBody = { status: string; data: { title: string } }
type LegacyBody = { code: number; data?: { title: string } }

const ok: VideoParseInfo = {
  author: { uid: 'u', name: 'n', avatar: 'a' },
  title: 't',
  video_url: 'vu',
  music_url: '',
  cover_url: 'c',
  images: [],
}

beforeEach(() => {
  registerParser('douyin', {
    urlParser: { parseShareUrl: async () => ok },
    idParser: { parseVideoId: async () => ok },
  })
})

const app = new Hono().route('/api/v1', v1).route('/video', legacy)

describe('v1 /parse', () => {
  it('缺失 url → 400 MISSING_PARAMETER', async () => {
    const res = await app.request('/api/v1/parse')
    const j = (await res.json()) as ErrBody
    expect(res.status).toBe(400)
    expect(j.error.code).toBe('MISSING_PARAMETER')
  })

  it('无法识别平台 → 400 UNSUPPORTED_URL', async () => {
    const res = await app.request('/api/v1/parse?url=https://example.com/x')
    const j = (await res.json()) as ErrBody
    expect(res.status).toBe(400)
    expect(j.error.code).toBe('UNSUPPORTED_URL')
  })

  it('解析成功 → v1 success', async () => {
    const res = await app.request('/api/v1/parse?url=https://v.douyin.com/abc')
    const j = (await res.json()) as SuccessBody
    expect(j.status).toBe('success')
    expect(j.data.title).toBe('t')
  })
})

describe('v1 /parse/:source/:video_id', () => {
  it('未知 source → 400', async () => {
    const res = await app.request('/api/v1/parse/unknown/123')
    const j = (await res.json()) as ErrBody
    expect(j.error.code).toBe('UNSUPPORTED_SOURCE')
  })

  it('不支持 ID 解析 → 400', async () => {
    const res = await app.request('/api/v1/parse/redbook/123')
    const j = (await res.json()) as ErrBody
    expect(j.error.code).toBe('ID_PARSE_NOT_SUPPORTED')
  })

  it('解析成功', async () => {
    const res = await app.request('/api/v1/parse/douyin/123')
    const j = (await res.json()) as SuccessBody
    expect(j.data.title).toBe('t')
  })
})

describe('legacy', () => {
  it('share/url/parse 成功 → code 200', async () => {
    const res = await app.request('/video/share/url/parse?url=https://v.douyin.com/abc')
    const j = (await res.json()) as LegacyBody
    expect(j.code).toBe(200)
    expect(j.data!.title).toBe('t')
  })

  it('share/url/parse 失败 → code 201', async () => {
    const res = await app.request('/video/share/url/parse?url=https://example.com/x')
    const j = (await res.json()) as LegacyBody
    expect(j.code).toBe(201)
  })
})
