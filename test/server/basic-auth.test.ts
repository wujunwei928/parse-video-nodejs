// test/server/basic-auth.test.ts
import { describe, it, expect } from 'vitest'
import { Hono } from 'hono'
import { basicAuthMiddleware } from '../../src/server/middleware/basic-auth'

function appWith(user: string, pass: string, exempt: string[] = []) {
  const app = new Hono()
  app.use('*', basicAuthMiddleware(user, pass, new Set(exempt)))
  app.get('/api/x', (c) => c.text('ok'))
  app.get('/', (c) => c.text('home'))
  return app
}

describe('basicAuthMiddleware', () => {
  it('未配置用户名密码时直接放行', async () => {
    const res = await appWith('', '', ['/']).request('/api/x')
    expect(res.status).toBe(200)
  })

  it('豁免路径放行', async () => {
    const res = await appWith('u', 'p', ['/']).request('/')
    expect(res.status).toBe(200)
  })

  it('无凭证返回 401', async () => {
    const res = await appWith('u', 'p').request('/api/x')
    expect(res.status).toBe(401)
  })

  it('错误凭证返回 401', async () => {
    const res = await appWith('u', 'p').request('/api/x', {
      headers: { Authorization: 'Basic ' + btoa('bad:bad') },
    })
    expect(res.status).toBe(401)
  })

  it('正确凭证放行', async () => {
    const res = await appWith('u', 'p').request('/api/x', {
      headers: { Authorization: 'Basic ' + btoa('u:p') },
    })
    expect(res.status).toBe(200)
  })
})
