// test/parsers/xinpianchang.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/xinpianchang'

const HTML = `<script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"detail":{"title":"新片场标题","cover":"https://cover.jpg","video":{"content":{"progressive":[{"url":"https://v.mp4"}]}},"author":{"userinfo":{"username":"新片场作者","avatar":"https://avatar.jpg"}}}}}}</script>`
beforeEach(() => {
  mockFetch([{ match: (u) => u.includes('xinpianchang.com'), body: HTML, contentType: 'text/html' }])
})
describe('xinpianchang', () => {
  it('解析 __NEXT_DATA__', async () => {
    const info = await parseVideoShareUrl('https://www.xinpianchang.com/a123')
    expect(info.title).toBe('新片场标题')
    expect(info.video_url).toBe('https://v.mp4')
    expect(info.author.name).toBe('新片场作者')
  })
})
