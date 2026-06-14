// test/parsers/index.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  parseVideoShareUrl,
  parseVideoShareUrlByRegexp,
  parseVideoId,
  batchParseVideoId,
} from '../../src/parsers'
import { registerParser, getEntryBySource } from '../../src/parsers/registry'
import type { VideoParseInfo } from '../../src/core/types'

const stub = (over: Partial<VideoParseInfo> = {}): VideoParseInfo => ({
  author: { uid: 'u', name: 'n', avatar: 'a' },
  title: 't',
  video_url: 'vu',
  music_url: '',
  cover_url: 'c',
  images: [],
  ...over,
})

beforeEach(() => {
  // 为 douyin 注册 stub parser（仅测试用）
  registerParser('douyin', {
    urlParser: { parseShareUrl: async () => stub({ title: 'from-url' }) },
    idParser: { parseVideoId: async () => stub({ title: 'from-id' }) },
  })
})

describe('parseVideoShareUrl', () => {
  it('按域名路由到对应平台 urlParser', async () => {
    const r = await parseVideoShareUrl('https://v.douyin.com/abc')
    expect(r.title).toBe('from-url')
  })

  it('未知域名抛错', async () => {
    await expect(parseVideoShareUrl('https://unknown.com/x')).rejects.toThrow()
  })

  it('平台未注册 parser 抛错', async () => {
    // kuaishou 元数据存在但 parser 未注册
    await expect(parseVideoShareUrl('https://v.kuaishou.com/x')).rejects.toThrow()
  })
})

describe('parseVideoShareUrlByRegexp', () => {
  it('从分享文案提取 URL 后解析', async () => {
    const r = await parseVideoShareUrlByRegexp('文案 https://v.douyin.com/abc 结尾')
    expect(r.title).toBe('from-url')
  })
})

describe('parseVideoId', () => {
  it('按 source 调 idParser', async () => {
    const r = await parseVideoId('douyin', '123')
    expect(r.title).toBe('from-id')
  })

  it('平台不支持 ID 解析抛错', async () => {
    await expect(parseVideoId('redbook', '123')).rejects.toThrow()
  })
})

describe('batchParseVideoId', () => {
  it('并发解析，返回每条结果', async () => {
    const m = await batchParseVideoId('douyin', ['1', '2'])
    expect(m.get('1')?.info?.title).toBe('from-id')
    expect(m.get('2')?.info?.title).toBe('from-id')
  })

  it('单条失败不影响其他', async () => {
    registerParser('douyin', {
      idParser: {
        parseVideoId: async (id) => {
          if (id === 'bad') throw new Error('boom')
          return stub()
        },
      },
    })
    const m = await batchParseVideoId('douyin', ['ok', 'bad'])
    expect(m.get('ok')?.info).toBeDefined()
    expect(m.get('bad')?.error).toBeDefined()
  })
})
