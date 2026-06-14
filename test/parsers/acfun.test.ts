// test/parsers/acfun.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/acfun'

const HTML = `
<script>var videoInfo = {"title":"AcFun视频","cover":"https://cover.jpg"};</script>
<script>var playInfo = {"streams":[{"playUrls":["https://v.m3u8"]}]};</script>
`
beforeEach(() => {
  mockFetch([{ match: (u) => u.includes('acfun.cn'), body: HTML, contentType: 'text/html' }])
})
describe('acfun', () => {
  it('解析（两个 var）', async () => {
    const info = await parseVideoShareUrl('https://www.acfun.cn/v/ac123')
    expect(info.title).toBe('AcFun视频')
    expect(info.cover_url).toBe('https://cover.jpg')
    expect(info.video_url).toBe('https://v.m3u8')
  })
})
