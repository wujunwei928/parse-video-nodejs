// test/core/http.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchText, fetchWithRedirect, setDispatcherFactory } from '../../src/core/http'

beforeEach(() => {
  vi.unstubAllGlobals()
  setDispatcherFactory({})
})

describe('fetchText', () => {
  it('GET 文本并返回 url/status/body，并携带 UA', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>ok</html>', { status: 200, headers: { location: '' } })),
    )
    const res = await fetchText('https://x.com/a', { ua: 'UA' })
    expect(res.status).toBe(200)
    expect(res.body).toBe('<html>ok</html>')
    // ky v1 内部把 url+options 合并为单个 Request 传给底层 fetch，
    // 故断言首参为 Request 且其 headers 含 UA（兼容 ky v1 行为）。
    expect(fetch).toHaveBeenCalledTimes(1)
    const firstArg = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]![0]
    expect(firstArg).toBeInstanceOf(Request)
    expect(firstArg.headers.get('user-agent')).toBe('UA')
  })
})

describe('fetchWithRedirect', () => {
  it('manual 模式返回首个 3xx 的 location', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 302, headers: { location: 'https://t.com/b' } })),
    )
    const res = await fetchWithRedirect('https://x.com/a', { redirect: 'manual', ua: 'UA' })
    expect(res.status).toBe(302)
    expect(res.location).toBe('https://t.com/b')
  })

  it('follow 模式跟随重定向到最终页', async () => {
    let calls = 0
    vi.stubGlobal('fetch', async () => {
      calls++
      if (calls === 1) return new Response(null, { status: 302, headers: { location: 'https://t.com/b' } })
      return new Response('final', { status: 200 })
    })
    const res = await fetchWithRedirect('https://x.com/a', { redirect: 'follow', ua: 'UA' })
    expect(res.status).toBe(200)
    expect(res.body).toBe('final')
    expect(res.url).toBe('https://t.com/b')
  })

  it('predicate 模式：谓词为 false 时停止跟随', async () => {
    let calls = 0
    vi.stubGlobal('fetch', async () => {
      calls++
      if (calls === 1) return new Response(null, { status: 302, headers: { location: 'https://t.com/other' } })
      return new Response('final', { status: 200 })
    })
    const res = await fetchWithRedirect('https://x.com/a', {
      redirect: () => false,
      ua: 'UA',
    })
    expect(res.status).toBe(302)
    expect(res.location).toBe('https://t.com/other')
    expect(calls).toBe(1)
  })

  it('predicate 模式：谓词为 true 时继续跟随', async () => {
    let calls = 0
    vi.stubGlobal('fetch', async () => {
      calls++
      if (calls === 1)
        return new Response(null, { status: 302, headers: { location: 'https://t.com/short-video/abc' } })
      return new Response('final', { status: 200 })
    })
    const res = await fetchWithRedirect('https://x.com/a', {
      redirect: (req) => /\/short-video\//.test(new URL(req.url).pathname),
      ua: 'UA',
    })
    expect(res.status).toBe(200)
    expect(res.body).toBe('final')
    expect(calls).toBe(2)
  })

  it('超过 maxRedirects 抛错', async () => {
    vi.stubGlobal(
      'fetch',
      async () => new Response(null, { status: 302, headers: { location: 'https://x.com/a' } }),
    )
    await expect(
      fetchWithRedirect('https://x.com/a', { redirect: 'follow', maxRedirects: 2, ua: 'UA' }),
    ).rejects.toThrow()
  })
})
