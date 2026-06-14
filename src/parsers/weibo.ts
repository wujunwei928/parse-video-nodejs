// src/parsers/weibo.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { postText, getPath, ParseError } from '../core'
import type { VideoParseInfo, ImgInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

// 硬编码 Cookie（对齐 Go weibo.go，用于提高视频清晰度）
const WEIBO_COOKIE =
  'login_sid_t=6b652c77c1a4bc50cb9d06b24923210d; cross_origin_proto=SSL; WBStorage=2ceabba76d81138d|undefined; SUB=_2AkMXuScYf8NxqwJRmf8RzmnhaoxwzwDEieKh5dbDJRMxHRl-yT9jqhALtRB6PDkJ9w8OaqJAbsgjdEWtIcilcZxHG7rw; SUBP=0033WrSXqPxfM72-Ws9jqgMF55529P9D9W5Qx3Mf.RCfFAKC3smW0px0'

/** 去 HTML 标签 —— 对齐 Go cleanText */
function cleanText(s: string): string {
  return s.replace(/<[^>]*>/g, '').trim()
}

/** 从 pics 取最大图 URL —— 对齐 Go getPicUrl */
function pickPicUrls(pics: any[]): ImgInfo[] {
  const out: ImgInfo[] = []
  for (const pic of pics) {
    const url =
      getPath(pic, 'large.url') ??
      getPath(pic, 'original.url') ??
      getPath(pic, 'bmiddle.url') ??
      getPath(pic, 'url')
    if (url) out.push({ url: url as string, live_photo_url: '' })
  }
  return out
}

/** 按视频 ID 解析 —— 对齐 Go weibo.parseVideoID（POST form-urlencoded） */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const res = await postText(
    `https://h5.video.weibo.com/api/component?page=/show/${videoId}`,
    `data={"Component_Play_Playinfo":{"oid":"${videoId}"}}`,
    {
      contentType: 'application/x-www-form-urlencoded',
      ua: UA_MOBILE,
      extraHeaders: {
        Cookie: WEIBO_COOKIE,
        Referer: `https://h5.video.weibo.com/show/${videoId}`,
      },
    },
  )
  const data = getPath(JSON.parse(res.body), 'data.Component_Play_Playinfo')
  // urls 取第一个值（码率最高）
  let videoUrl = ''
  const urls = getPath(data, 'urls') as Record<string, string> | undefined
  if (urls) {
    for (const v of Object.values(urls)) {
      if (v) {
        videoUrl = 'https:' + v
        break
      }
    }
  }
  return {
    author: {
      uid: '',
      name: (getPath(data, 'author') as string) ?? '',
      avatar: 'https:' + ((getPath(data, 'avatar') as string) ?? ''),
    },
    title: cleanText((getPath(data, 'title') as string) ?? ''),
    video_url: videoUrl,
    music_url: '',
    cover_url: 'https:' + ((getPath(data, 'cover_image') as string) ?? ''),
    images: [],
  }
}

/** 按分享链接解析 —— 对齐 Go weibo.parseShareUrl */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const u = new URL(shareUrl)
  if (shareUrl.includes('show?fid=')) {
    const fid = u.searchParams.getAll('fid')[0]
    if (!fid) throw new ParseError('PARSE_FAILED', 'can not parse video id from share url')
    return parseVideoId(fid)
  }
  if (shareUrl.includes('/tv/show/')) {
    return parseVideoId(u.pathname.replace('/tv/show/', ''))
  }
  // 其余路径取最后一段作为 videoId
  const parts = u.pathname.replace(/^\/|\/$/g, '').split('/')
  if (parts.length >= 2) return parseVideoId(parts[parts.length - 1]!)
  throw new ParseError('PARSE_FAILED', 'unsupported weibo url format')
}

// pickPicUrls 暂未在主流程使用，保留以对齐 Go 图集场景（本批次聚焦视频）
void pickPicUrls

registerParser('weibo', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
