// src/parsers/quanmin.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

/** 按 videoId 解析 —— 对齐 Go quanmin.parseVideoID（errno 检查 + clarityUrl.1） */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const res = await fetchText(
    `https://quanmin.hao222.com/wise/growth/api/sv/immerse?source=share-h5&pd=qm_share_mvideo&_format=json&vid=${videoId}`,
    { ua: UA_MOBILE },
  )
  const root: any = JSON.parse(res.body)
  if (Number(getPath(root, 'errno')) !== 0) throw new ParseError('PARSE_FAILED', (getPath(root, 'error') as string) ?? 'err')
  const statusText = getPath(root, 'data.meta.statusText') as string | undefined
  if (statusText) throw new ParseError('PARSE_FAILED', statusText)
  const data = getPath(root, 'data')
  let title: string = (getPath(data, 'meta.title') as string) ?? ''
  if (!title) title = (getPath(data, 'shareInfo.title') as string) ?? ''
  return {
    author: {
      uid: (getPath(data, 'author.id') as string) ?? '',
      name: (getPath(data, 'author.name') as string) ?? '',
      avatar: (getPath(data, 'author.icon') as string) ?? '',
    },
    title,
    video_url: (getPath(data, 'meta.video_info.clarityUrl.1.url') as string) ?? '',
    music_url: '',
    cover_url: (getPath(data, 'meta.image') as string) ?? '',
    images: [],
  }
}

/** 按分享链接解析 —— 对齐 Go quanmin.parseShareUrl（query vid） */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const videoId = new URL(shareUrl).searchParams.get('vid')
  if (!videoId) throw new ParseError('PARSE_FAILED', 'parse video_id from share url fail')
  return parseVideoId(videoId)
}

registerParser('quanmin', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
