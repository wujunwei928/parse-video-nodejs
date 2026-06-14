// src/parsers/xinpianchang.ts
import { fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { registerParser } from './registry'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/84.0.4147.125 Safari/537.36'

/**
 * 按分享链接解析 —— 对齐 Go xinpianchang.parseShareUrl。
 * goquery 取 #__NEXT_DATA__ 文本 → 此处用正则提取该 script 内容 → JSON 解析。
 */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const res = await fetchText(shareUrl, {
    ua: UA,
    extraHeaders: { Referer: 'https://www.xinpianchang.com/', 'Upgrade-Insecure-Requests': '1' },
  })
  const m = res.body.match(/<script[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i)
  if (!m) throw new ParseError('PARSE_FAILED', 'parse video json info from html fail')
  const data = getPath(JSON.parse(m[1]!.trim()), 'props.pageProps.detail')
  return {
    author: {
      uid: '',
      name: (getPath(data, 'author.userinfo.username') as string) ?? '',
      avatar: (getPath(data, 'author.userinfo.avatar') as string) ?? '',
    },
    title: (getPath(data, 'title') as string) ?? '',
    video_url: (getPath(data, 'video.content.progressive.0.url') as string) ?? '',
    music_url: '',
    cover_url: (getPath(data, 'cover') as string) ?? '',
    images: [],
  }
}

registerParser('xinpianchang', { urlParser: { parseShareUrl } })
