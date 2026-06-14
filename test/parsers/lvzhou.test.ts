// test/parsers/lvzhou.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import '../../src/parsers/lvzhou'

const HTML = `
<video src="https://v.mp4"></video>
<a class="avatar"><img src="https://avatar.jpg"/></a>
<div class="video-cover" style="background-image:url(https://cover.jpg)"></div>
<div class="status-title">绿洲标题</div>
<div class="nickname">绿洲用户</div>
`
beforeEach(() => {
  mockFetch([{ match: (u) => u.includes('weibo.cn'), body: HTML, contentType: 'text/html' }])
})
describe('lvzhou', () => {
  it('正则提取 DOM 字段', async () => {
    const info = await parseVideoShareUrl('https://m.weibo.cn/detail/123')
    expect(info.video_url).toBe('https://v.mp4')
    expect(info.cover_url).toBe('https://cover.jpg')
    expect(info.author.name).toBe('绿洲用户')
    expect(info.author.avatar).toBe('https://avatar.jpg')
    expect(info.title).toBe('绿洲标题')
  })
})
