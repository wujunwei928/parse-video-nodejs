// test/server/response.test.ts
import { describe, it, expect } from 'vitest'
import { Hono } from 'hono'
import { sendSuccess, sendError, sendLegacy } from '../../src/server/response'

function call(fn: (c: never) => unknown) {
  const app = new Hono()
  app.get('/', (c) => fn(c as never) as never)
  return app.request('/')
}

describe('response', () => {
  it('sendSuccess → v1 success 格式', async () => {
    const res = await call((c) => sendSuccess(c, { a: 1 }))
    const json = await res.json()
    expect(json).toEqual({ status: 'success', data: { a: 1 } })
  })

  it('sendError → v1 error 格式 + 状态码', async () => {
    const res = await call((c) => sendError(c, 422, 'PARSE_FAILED', '失败'))
    expect(res.status).toBe(422)
    const json = await res.json()
    expect(json).toEqual({ status: 'error', error: { code: 'PARSE_FAILED', message: '失败' } })
  })

  it('sendLegacy 成功', async () => {
    const res = await call((c) => sendLegacy(c, { a: 1 } as never, undefined))
    const json = await res.json()
    expect(json).toEqual({ code: 200, msg: '解析成功', data: { a: 1 } })
  })

  it('sendLegacy 失败', async () => {
    const res = await call((c) => sendLegacy(c, undefined, new Error('炸了')))
    const json = await res.json()
    expect(json).toEqual({ code: 201, msg: '炸了' })
  })
})
