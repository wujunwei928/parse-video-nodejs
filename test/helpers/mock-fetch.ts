// test/helpers/mock-fetch.ts
import { vi } from 'vitest'

export interface MockRoute {
  /** URL 匹配谓词；按 routes 数组顺序逐一匹配，首个命中即返回 */
  match: (url: string) => boolean
  /** HTTP status，默认 200 */
  status?: number
  /** 响应体，默认空字符串 */
  body?: string
  /** 重定向 Location（302 时使用） */
  location?: string
  /** Content-Type 头 */
  contentType?: string
}

/**
 * mock 全局 fetch，按 routes 顺序匹配 URL。
 * ky（fetchText/postText）与 fetchWithRedirect 都基于底层 fetch，
 * mock 一处即可覆盖全部 HTTP 路径（含 302 + location 重定向）。
 *
 * 注意：ky v1 会把 url+options 合并为单个 Request 传入 fetch，
 * 因此 helper 需要从 Request.url 解析真实 URL。
 */
export function mockFetch(routes: MockRoute[]): void {
  const fn = async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url
    for (const r of routes) {
      if (r.match(url)) {
        const headers = new Headers()
        if (r.location) headers.set('location', r.location)
        if (r.contentType) headers.set('content-type', r.contentType)
        return new Response(r.body ?? '', { status: r.status ?? 200, headers })
      }
    }
    return new Response('', { status: 404 })
  }
  vi.stubGlobal('fetch', vi.fn(fn))
}
