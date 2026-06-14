// src/core/http.ts
import ky from 'ky'
import { UA_MOBILE } from './user-agent'

/** 代理 dispatcher 注入点：Node 注入 undici dispatcher，Edge 不注入 */
export interface DispatcherFactory {
  getDispatcher?: () => unknown
}

let dispatcherFactory: DispatcherFactory = {}

/** 由 adapter 在启动时注入（仅 node.ts 注入真实 ProxyAgent） */
export function setDispatcherFactory(f: DispatcherFactory): void {
  dispatcherFactory = f
}

/** 从注入点取 dispatcher（供 ky/fetch 的 dispatcher 选项使用，Edge 下返回空对象降级） */
function getDispatcherOpt(): Record<string, unknown> {
  const d = dispatcherFactory.getDispatcher?.()
  return d ? { dispatcher: d } : {}
}

/** 常规 GET 文本（ky 跟随重定向）—— 用于 22 个同构平台 */
export interface FetchTextOpts {
  ua?: string
  extraHeaders?: Record<string, string>
  timeoutMs?: number
}
export interface FetchTextResult {
  url: string
  status: number
  body: string
  headers: Headers
}
export async function fetchText(url: string, opts: FetchTextOpts = {}): Promise<FetchTextResult> {
  const headers: Record<string, string> = { 'User-Agent': opts.ua ?? UA_MOBILE, ...(opts.extraHeaders ?? {}) }
  const res = await ky(url, {
    method: 'GET',
    headers,
    timeout: opts.timeoutMs ?? 15_000,
    redirect: 'follow',
    throwHttpErrors: false,
    ...(getDispatcherOpt() as object),
  })
  const body = await res.text()
  return { url: res.url, status: res.status, body, headers: res.headers }
}

/** 重定向策略 */
export type RedirectPolicy =
  | 'follow'
  | 'manual' // 对应 resty.NoRedirectPolicy
  | ((req: Request, via: Request[]) => boolean) // 对应 resty.RedirectPolicyFunc

export interface FetchRedirectOpts {
  ua?: string
  redirect?: RedirectPolicy
  maxRedirects?: number
  extraHeaders?: Record<string, string>
  timeoutMs?: number
}
export interface HttpResult {
  url: string
  status: number
  location: string | null
  body: string
  headers: Headers
}

/**
 * 可控重定向 HTTP 客户端，用于抖音(manual)、快手(predicate) 等精细场景。
 * 基于原生 fetch(redirect:'manual') + 手动跟随循环实现。
 */
export async function fetchWithRedirect(url: string, opts: FetchRedirectOpts = {}): Promise<HttpResult> {
  const policy = opts.redirect ?? 'follow'
  const maxRedirects = opts.maxRedirects ?? 10
  const headers: Record<string, string> = { 'User-Agent': opts.ua ?? UA_MOBILE, ...(opts.extraHeaders ?? {}) }
  const via: Request[] = []

  let curUrl = url
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const req = new Request(curUrl, { headers })
    const res = await fetch(req, {
      redirect: 'manual',
      signal: AbortSignal.timeout(opts.timeoutMs ?? 15_000),
      ...(getDispatcherOpt() as object),
    })
    const status = res.status
    const location = res.headers.get('location')

    if (status >= 300 && status < 400 && location) {
      // 是重定向
      if (policy === 'manual') {
        return { url: curUrl, status, location, body: '', headers: res.headers }
      }
      if (typeof policy === 'function') {
        via.push(req)
        const next = new Request(new URL(location, curUrl).toString(), { headers })
        if (!policy(next, via)) {
          return { url: curUrl, status, location, body: '', headers: res.headers }
        }
        curUrl = next.url
        continue
      }
      // follow
      via.push(req)
      curUrl = new URL(location, curUrl).toString()
      continue
    }

    // 非重定向：最终响应
    const body = await res.text()
    return { url: curUrl, status, location: null, body, headers: res.headers }
  }
  throw new Error(`重定向次数超过上限 ${maxRedirects}`)
}

/** 便捷方法：POST（微博/最右/皮皮搞笑用） */
export async function postText(
  url: string,
  body: string | Record<string, unknown>,
  opts: FetchTextOpts & { contentType?: string } = {},
): Promise<FetchTextResult> {
  const headers: Record<string, string> = {
    'User-Agent': opts.ua ?? UA_MOBILE,
    'Content-Type': opts.contentType ?? 'application/json',
    ...(opts.extraHeaders ?? {}),
  }
  const res = await ky(url, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
    timeout: opts.timeoutMs ?? 15_000,
    redirect: 'follow',
    throwHttpErrors: false,
    ...(getDispatcherOpt() as object),
  })
  return { url: res.url, status: res.status, body: await res.text(), headers: res.headers }
}
