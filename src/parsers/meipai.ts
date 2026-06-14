// src/parsers/meipai.ts
import { fetchText, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { registerParser } from './registry'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.88 Safari/537.36'

/** 反转字符串 —— 对齐 Go meipai.reverseString */
function reverseString(s: string): string {
  return s.split('').reverse().join('')
}

/**
 * hex → { pre: 后2位, tail: 前面位 } —— 对齐 Go meipai.getDec。
 * 用注释 9812 拆位逻辑：parseInt(hex,16) 后从后往前逐位取模，
 * 末 2 位入 pre（unshift 保持顺序），其余入 tail。
 * 例：getDec('2664') → parseInt=9828 → 各位 9,8,2,8 → pre=[9,8], tail=[2,8]。
 */
export function getDec(hex: string): { pre: number[]; tail: number[] } {
  const n = parseInt(hex, 16)
  const length = String(n).length
  const pre: number[] = []
  const tail: number[] = []
  let tmpN = n
  for (let i = 0; i <= length - 1; i++) {
    const tmp = tmpN % 10
    tmpN = (tmpN - tmp) / 10
    if (i >= length - 2) pre.unshift(tmp)
    else tail.unshift(tmp)
  }
  return { pre, tail }
}

/** 按 b[0]/b[1] 切片并删除中间段 —— 对齐 Go meipai.subStr */
function subStr(s: string, b: number[]): string {
  if (b.length < 2) throw new Error('substr param b length is not correct')
  const c = s.slice(0, b[0]!)
  const d = s.slice(b[0]!, b[0]! + b[1]!)
  const temp = s.slice(b[0]!).split(d).join('')
  return c + temp
}

/** 计算新位置 —— 对齐 Go meipai.getPos */
function getPos(s: string, b: number[]): number[] {
  if (b.length < 2) throw new Error('getpos param b length is not correct')
  b[0] = s.length - b[0]! - b[1]!
  return b
}

/** 合法 base64 校验（对齐 Go base64.StdEncoding 严格性：仅 [A-Za-z0-9+/] + 0-2 个 = + 4 倍数） */
function isValidBase64(s: string): boolean {
  return /^[A-Za-z0-9+/]*={0,2}$/.test(s) && s.length % 4 === 0
}

/**
 * 解码 base64 自定义串得视频 URL —— 对齐 Go meipai.parseVideoBs64。
 * 步骤：取前4位 hex（反转）→ getDec 拆位 → subStr/getPos 变换 → atob 解码。
 */
function parseVideoBs64(videoBs64: string): string {
  const hex = videoBs64.slice(0, 4)
  const str = videoBs64.slice(4)
  const hex1 = reverseString(hex)
  const dec = getDec(hex1)
  const d = subStr(str, dec.pre)
  const p = getPos(d, dec.tail)
  const kk = subStr(d, p)
  if (!isValidBase64(kk)) throw new Error('invalid base64 after decode')
  const decoded = atob(kk)
  return 'https:' + decoded
}

/** 从 HTML 中按正则取首个捕获组（trim），无匹配返回空串 */
function matchAttr(html: string, re: RegExp): string {
  return html.match(re)?.[1]?.trim() ?? ''
}

/**
 * 按分享链接解析 —— 对齐 Go meipai.parseShareUrl（goquery → 此处正则等价）。
 * #shareMediaBtn[data-video] + parseVideoBs64；#detailVideo img[src]；
 * .detail-cover-title 文本；.detail-avatar 的 alt/src。
 */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const res = await fetchText(shareUrl, { ua: UA })
  const body = res.body
  const videoBs64 = matchAttr(body, /<[^>]*\bid=["']shareMediaBtn["'][^>]*\bdata-video=["']([^"']+)/i)
  if (!videoBs64) throw new ParseError('PARSE_FAILED', 'parse video base64 from share url fail')
  let videoUrl = ''
  try {
    videoUrl = parseVideoBs64(videoBs64)
  } catch {
    throw new ParseError('PARSE_FAILED', 'parse video play url fail')
  }
  const coverUrl = matchAttr(body, /<[^>]*\bid=["']detailVideo["'][^>]*>[\s\S]*?<img[^>]*\bsrc=["']([^"']+)/i)
  const userName = matchAttr(body, /class=["']detail-avatar["'][^>]*\balt=["']([^"']+)/i)
  const userAvatar = matchAttr(body, /class=["']detail-avatar["'][^>]*\bsrc=["']([^"']+)/i)
  const title = matchAttr(body, /class=["']detail-cover-title["'][^>]*>([^<]*)/)
  return {
    author: { uid: '', name: userName, avatar: 'https:' + userAvatar },
    title,
    video_url: videoUrl,
    music_url: '',
    cover_url: coverUrl,
    images: [],
  }
}

/** 按 videoId 解析 —— 对齐 Go meipai.parseVideoID */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  return parseShareUrl(`https://www.meipai.com/video/${videoId}`)
}

registerParser('meipai', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
