// test/parsers/registry.test.ts
import { describe, it, expect } from 'vitest'
import { getEntryBySource, findEntryByDomain, registerParser, PLATFORMS } from '../../src/parsers/registry'

describe('registry', () => {
  it('包含 26 个平台', () => {
    expect(PLATFORMS.length).toBe(26)
  })

  it('抖音元数据正确', () => {
    const e = getEntryBySource('douyin')!
    expect(e.name).toBe('抖音')
    expect(e.domains).toContain('v.douyin.com')
    expect(e.supportsUrl).toBe(true)
    expect(e.supportsId).toBe(true)
  })

  it('按域名查找（strings.Contains 语义）', () => {
    expect(findEntryByDomain('https://v.douyin.com/abc')?.source).toBe('douyin')
    expect(findEntryByDomain('https://b23.tv/xxx')?.source).toBe('bilibili')
  })

  it('未知域名返回 undefined', () => {
    expect(findEntryByDomain('https://example.com')).toBeUndefined()
  })

  it('registerParser 注入 parser 实现', () => {
    const fake = { parseShareUrl: async () => ({}) as never }
    registerParser('douyin', { urlParser: fake })
    expect(getEntryBySource('douyin')?.urlParser).toBe(fake)
  })

  it('小红书只支持 url 解析', () => {
    const e = getEntryBySource('redbook')!
    expect(e.supportsUrl).toBe(true)
    expect(e.supportsId).toBe(false)
  })
})
