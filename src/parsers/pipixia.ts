// src/parsers/pipixia.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchWithRedirect, fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo, ImgInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

/** 按视频 ID 解析 —— 对齐 Go pipiXia.parseVideoID */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const reqUrl = `https://api.pipix.com/bds/cell/cell_comment/?offset=0&cell_type=1&api_version=1&cell_id=${videoId}&ac=wifi&channel=huawei_1319_64&aid=1319&app_name=super`
  const res = await fetchText(reqUrl, { ua: UA_MOBILE })
  const data = getPath(JSON.parse(res.body), 'data.cell_comments.0.comment_info.item')
  if (!data) throw new ParseError('PARSE_FAILED', 'get video info fail')
  const authorId = getPath(data, 'author.id') as string

  // 图集：note.multi_image
  const imagesObjArr: any[] = (getPath(data, 'note.multi_image') as any[]) ?? []
  const images: ImgInfo[] = []
  for (const it of imagesObjArr) {
    const u = getPath(it, 'url_list.0.url') as string | undefined
    if (u) images.push({ url: u, live_photo_url: '' })
  }

  // 视频：先用 video.video_high（备用，可能有水印），再从 comments 中找同 author 的无水印视频
  let videoUrl = (getPath(data, 'video.video_high.url_list.0.url') as string) ?? ''
  for (const c of (getPath(data, 'comments') as any[]) ?? []) {
    const cv = getPath(c, 'item.video.video_high.url_list.0.url') as string | undefined
    if (getPath(c, 'item.author.id') === authorId && cv) {
      videoUrl = cv
      break
    }
  }

  return {
    author: {
      uid: '',
      name: (getPath(data, 'author.name') as string) ?? '',
      avatar: (getPath(data, 'author.avatar.download_list.0.url') as string) ?? '',
    },
    title: (getPath(data, 'content') as string) ?? '',
    video_url: videoUrl,
    music_url: '',
    cover_url: (getPath(data, 'cover.url_list.0.url') as string) ?? '',
    images,
  }
}

/** 按分享链接解析 —— 对齐 Go pipiXia.parseShareUrl（短链 manual 重定向） */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const r = await fetchWithRedirect(shareUrl, { redirect: 'manual', ua: UA_MOBILE })
  if (!r.location) throw new ParseError('PARSE_FAILED', 'parse video id from share url fail')
  const videoId = new URL(r.location).pathname.replace(/^\/|\/$/g, '').replace('item/', '')
  if (!videoId) throw new ParseError('PARSE_FAILED', 'parse video id from share url fail')
  return parseVideoId(videoId)
}

registerParser('pipixia', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
