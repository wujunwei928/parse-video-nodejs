// src/parsers/haokan.ts
import { fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

/** 按 videoId 解析 —— 对齐 Go haokan.parseVideoID（_format=json + errno 检查） */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const res = await fetchText(`https://haokan.baidu.com/v?_format=json&vid=${videoId}`, { ua: UA_MOBILE })
  const root = JSON.parse(res.body)
  if (Number(getPath(root, 'errno')) !== 0) throw new ParseError('PARSE_FAILED', (getPath(root, 'error') as string) ?? 'err')
  const data = getPath(root, 'data.apiData.curVideoMeta')
  return {
    author: {
      uid: (getPath(data, 'mth.mthid') as string) ?? '',
      name: (getPath(data, 'mth.author_name') as string) ?? '',
      avatar: (getPath(data, 'mth.author_photo') as string) ?? '',
    },
    title: (getPath(data, 'title') as string) ?? '',
    video_url: (getPath(data, 'playurl') as string) ?? '',
    music_url: '',
    cover_url: (getPath(data, 'poster') as string) ?? '',
    images: [],
  }
}

/** 按分享链接解析 —— 对齐 Go haokan.parseShareUrl（query vid） */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const vids = new URL(shareUrl).searchParams.getAll('vid')
  if (!vids.length) throw new ParseError('PARSE_FAILED', 'can not parse video id from share url')
  return parseVideoId(vids[0]!)
}

registerParser('haokan', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
