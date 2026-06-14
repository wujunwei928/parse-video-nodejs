// test/parsers/quanminkge.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/quanminkge'

const HTML = `<script>window.__DATA__ = {"detail":{"content":"K歌内容","playurl_video":"https://v.mp4","cover":"https://cover.jpg","uid":"u1","nick":"K歌用户","avatar":"https://avatar.jpg"}};</script>`
beforeEach(() => {
  mockFetch([{ match: (u) => u.includes('kg.qq.com'), body: HTML, contentType: 'text/html' }])
})
describe('quanminkge', () => {
  it('?s= 解析', async () => {
    const info = await parseVideoShareUrl('https://kg.qq.com/node/play?s=abc')
    expect(info.title).toBe('K歌内容')
    expect(info.video_url).toBe('https://v.mp4')
    expect(info.author.name).toBe('K歌用户')
  })
})
