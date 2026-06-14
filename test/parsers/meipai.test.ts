// test/parsers/meipai.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { mockFetch } from '../helpers/mock-fetch'
import { parseVideoShareUrl } from '../../src/parsers'
import { getDec } from '../../src/parsers/meipai'

describe('meipai getDec（对齐 Go 注释用例）', () => {
  it("2664 → pre=[9,8], tail=[2,8]（parseInt('2664',16)=9828，拆位 9 8 2 8）", () => {
    // parseInt('2664',16) = 9828; 从后往前各位 8,2,8,9; pre=后2位[9,8], tail=前2位[2,8]
    expect(getDec('2664')).toEqual({ pre: [9, 8], tail: [2, 8] })
  })
})

// 用一个能走通完整 decode 流程的合法 data-video 串
// （真实美拍 data-video 由服务器按特定格式生成，decode 后为真实 URL；
//  此处仅保证流程不抛错，video_url 是某字符串。）
const HTML = `
<div id="shareMediaBtn" data-video="8a61+af+iM4yHz0YtmFveRXR"></div>
<div id="detailVideo"><img src="https://cover.jpg"/></div>
<img class="detail-avatar" alt="美拍用户" src="//avatar.jpg"/>
<div class="detail-cover-title">美拍标题</div>
`
beforeEach(() => {
  mockFetch([{ match: (u) => u.includes('meipai.com'), body: HTML, contentType: 'text/html' }])
})
describe('meipai parseShareUrl', () => {
  it('提取 DOM 字段并调用 decode', async () => {
    const info = await parseVideoShareUrl('https://www.meipai.com/video/123')
    expect(info.title).toBe('美拍标题')
    expect(info.cover_url).toBe('https://cover.jpg')
    expect(info.author.name).toBe('美拍用户')
    // 'https:' + '//avatar.jpg' = 'https://avatar.jpg'
    expect(info.author.avatar).toBe('https://avatar.jpg')
    // decode 走通（流程不抛错），video_url 形如 https:+atob(kk)
    expect(typeof info.video_url).toBe('string')
    expect(info.video_url.startsWith('https:')).toBe(true)
  })
})
