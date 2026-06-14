// src/parsers/bilibili.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchText, fetchWithRedirect, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { UA_BILIBILI } from '../core/user-agent'
import { registerParser } from './registry'

/** 从 URL 取 BVID —— 对齐 Go getBvidFromURL */
async function getBvid(rawURL: string): Promise<string> {
  const u = new URL(rawURL)
  if (u.host.includes('b23.tv')) {
    // b23.tv 短链：禁用自动重定向，取 location 后递归解析 BVID
    const r = await fetchWithRedirect(rawURL, { redirect: 'manual', ua: UA_BILIBILI })
    if (!r.location) throw new ParseError('PARSE_FAILED', '无法从b23.tv获取重定向链接')
    return getBvid(r.location)
  }
  if (u.host.includes('bilibili.com')) {
    const parts = u.pathname.replace(/^\/|\/$/g, '').split('/')
    if (parts.length >= 2 && parts[0] === 'video' && parts[1]!.startsWith('BV')) return parts[1]!
  }
  throw new ParseError('PARSE_FAILED', '不是有效的B站视频链接')
}

/** 按分享链接解析 —— 对齐 Go bilibili.parseShareUrl */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const bvid = await getBvid(shareUrl)

  // view API：取 cid + 视频元信息
  const viewRes = await fetchText(`https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`, {
    ua: UA_BILIBILI,
    extraHeaders: { Referer: 'https://www.bilibili.com/' },
  })
  const view: any = JSON.parse(viewRes.body)
  if (view.code !== 0) throw new ParseError('PARSE_FAILED', `B站API返回错误: ${view.message}`)
  const cid = getPath(view, 'data.pages.0.cid')
  if (cid === undefined) throw new ParseError('PARSE_FAILED', '视频没有可用的分页数据')

  // playurl API：取 durl
  const playRes = await fetchText(
    `https://api.bilibili.com/x/player/playurl?otype=json&fnver=0&fnval=0&qn=80&bvid=${bvid}&cid=${cid}&platform=html5`,
    { ua: UA_BILIBILI, extraHeaders: { Referer: 'https://www.bilibili.com/' } },
  )
  const play: any = JSON.parse(playRes.body)
  if (play.code !== 0) throw new ParseError('PARSE_FAILED', `B站API返回错误: ${play.message}`)
  const videoUrl = getPath(play, 'data.durl.0.url') as string | undefined
  if (!videoUrl) throw new ParseError('PARSE_FAILED', '无法获取该视频')

  return {
    author: {
      uid: String(getPath(view, 'data.owner.mid') ?? ''),
      name: (getPath(view, 'data.owner.name') as string) ?? '',
      avatar: (getPath(view, 'data.owner.face') as string) ?? '',
    },
    title: (getPath(view, 'data.title') as string) ?? '',
    video_url: videoUrl,
    music_url: '',
    cover_url: (getPath(view, 'data.pic') as string) ?? '',
    images: [],
  }
}

registerParser('bilibili', { urlParser: { parseShareUrl } })
