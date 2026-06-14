// test/core/url.test.ts
import { describe, it, expect } from 'vitest'
import { matchUrlFromString } from '../../src/core/url'

describe('matchUrlFromString', () => {
  it('从纯链接提取', () => {
    expect(matchUrlFromString('https://v.douyin.com/abc123/')).toBe('https://v.douyin.com/abc123/')
  })

  it('从分享文案提取链接', () => {
    const msg = '7.87 Pjm:/ 复制打开抖音 https://v.douyin.com/xyz789/'
    expect(matchUrlFromString(msg)).toBe('https://v.douyin.com/xyz789/')
  })

  it('提取带查询参数的链接', () => {
    const url = 'https://weibo.com/show?fid=123'
    expect(matchUrlFromString(`看这个 ${url}`)).toBe(url)
  })

  it('无链接时抛错', () => {
    expect(() => matchUrlFromString('没有链接的文字')).toThrow()
  })
})
