// src/core/url.ts
import { ParseError } from './errors'

const URL_RE = /https?:\/\/[\w.-]+[\w/-]*[\w.-:]*\??[\w=&:\-+%.]*\/*/

/** 从字符串中正则提取首个 URL（对齐 Go utils.RegexpMatchUrlFromString） */
export function matchUrlFromString(str: string): string {
  const found = URL_RE.exec(str)?.[0]
  if (!found) {
    throw new ParseError('UNSUPPORTED_URL', '无法从输入中提取有效链接', 400)
  }
  return found
}
