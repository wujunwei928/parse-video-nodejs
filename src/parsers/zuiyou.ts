// src/parsers/zuiyou.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { postText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

/** 按分享链接解析 —— 对齐 Go zuiYou.parseShareUrl（query pid → POST JSON） */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const pid = new URL(shareUrl).searchParams.getAll('pid')[0]
  if (!pid) throw new ParseError('PARSE_FAILED', 'can not parse video id from share url')
  const res = await postText(
    'https://share.xiaochuankeji.cn/planck/share/post/detail_h5',
    { h_av: '5.2.13.011', pid: Number(pid) },
    { ua: UA_MOBILE },
  )
  const data = getPath(JSON.parse(res.body), 'data.post')
  if (!data) throw new ParseError('PARSE_FAILED', 'get post fail')
  // imgs.0.id 作为 videoKey，到 videos 中取该 key 对应的视频
  const videoKey = (getPath(data, 'imgs.0.id') as string) ?? ''
  return {
    author: {
      uid: '',
      name: (getPath(data, 'member.name') as string) ?? '',
      avatar: (getPath(data, 'member.avatar_urls.origin.urls.0') as string) ?? '',
    },
    title: (getPath(data, 'content') as string) ?? '',
    video_url: (getPath(data, `videos.${videoKey}.url`) as string) ?? '',
    music_url: '',
    cover_url: (getPath(data, `videos.${videoKey}.cover_urls.0`) as string) ?? '',
    images: [],
  }
}

registerParser('zuiyou', { urlParser: { parseShareUrl } })
