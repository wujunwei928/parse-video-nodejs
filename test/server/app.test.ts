// test/server/app.test.ts
import { describe, it, expect } from 'vitest'
import { configure } from '../../src/server/config'
import { createApp } from '../../src/server/app'

type PlatformsBody = { status: string; data: { source: string }[] }

describe('createApp', () => {
  it('CORS 默认允许 *', async () => {
    configure({})
    const app = createApp()
    const res = await app.request('/api/v1/health', { headers: { Origin: 'https://x.com' } })
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*')
  })

  it('OPTIONS 预检返回 204', async () => {
    configure({})
    const app = createApp()
    const res = await app.request('/api/v1/health', { method: 'OPTIONS' })
    expect(res.status).toBe(204)
  })

  it('health 返回状态与平台数', async () => {
    configure({})
    const app = createApp()
    const res = await app.request('/api/v1/health')
    const j = (await res.json()) as { status: string; version: string; platforms: number }
    expect(j.status).toBe('ok')
    expect(j.platforms).toBe(26)
  })

  it('platforms 返回排序列表', async () => {
    configure({})
    const app = createApp()
    const res = await app.request('/api/v1/platforms')
    const j = (await res.json()) as PlatformsBody
    expect(j.status).toBe('success')
    expect(j.data[0]!.source).toBe('acfun')
  })
})
