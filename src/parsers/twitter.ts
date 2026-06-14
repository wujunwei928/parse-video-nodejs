// src/parsers/twitter.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchWithRedirect, fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo, ImgInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

/**
 * syndication token = (id/1e15*π) 转字符串后去掉所有 0 和 .
 * —— 对齐 Go twitter.getToken。Go 用 FormatFloat('f',-1) 得最短十进制（无指数），
 * 此处 JS Number/1e15 后值域一般在 1e3~1e4，String() 不会走指数表示，行为一致。
 */
function getToken(id: string): string {
  const token = (Number(id) / 1e15) * Math.PI
  return String(token).replace(/0/g, '').replace(/\./g, '')
}

/** 从推文 URL 提取 tweet ID —— 对齐 Go twitter.extractTweetId */
function extractTweetId(url: string): string {
  const m = url.match(/(?:twitter\.com|x\.com)\/[^/]+\/status(?:es)?\/(\d+)/)
  if (!m) throw new ParseError('PARSE_FAILED', `无法从 URL 中提取推文 ID: ${url}`)
  return m[1]!
}

/** 从 variants 选最高码率 mp4 —— 对齐 Go 内层循环 */
function pickBestMp4(variants: any[]): string {
  let url = ''
  let max = -1
  for (const v of variants) {
    if (getPath(v, 'content_type') !== 'video/mp4') continue
    const br = Number(getPath(v, 'bitrate') ?? 0)
    if (br > max || !url) {
      max = br
      url = (getPath(v, 'url') as string) ?? ''
    }
  }
  return url
}

/**
 * 按 videoId 解析 —— 对齐 Go twitter.parseVideoID（syndication API）。
 * mediaDetails 找 video/animated_gif → 取最高码率 mp4；
 * 无视频则尝试顶层 video.variants；仍无则收集 photo 图集。
 */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const token = getToken(videoId)
  const res = await fetchText(`https://cdn.syndication.twimg.com/tweet-result?id=${videoId}&token=${token}`, {
    ua: UA,
    extraHeaders: { Accept: 'application/json', Referer: 'https://platform.twitter.com/' },
  })
  if (res.status !== 200) throw new ParseError('PARSE_FAILED', `Twitter API 返回错误状态码: ${res.status}`)
  const root: any = JSON.parse(res.body)

  const authorName = (getPath(root, 'user.name') as string) ?? ''
  const authorScreen = (getPath(root, 'user.screen_name') as string) ?? ''
  let videoUrl = ''
  let coverUrl = ''
  const images: ImgInfo[] = []

  const mediaDetails: any[] = (getPath(root, 'mediaDetails') as any[]) ?? []
  for (const media of mediaDetails) {
    const type = getPath(media, 'type') as string
    if (type === 'video' || type === 'animated_gif') {
      coverUrl = (getPath(media, 'media_url_https') as string) ?? ''
      videoUrl = pickBestMp4((getPath(media, 'video_info.variants') as any[]) ?? [])
      break // 只取第一个视频
    }
  }

  // 无视频：尝试顶层 video.variants
  if (!videoUrl) {
    const topVariants = getPath(root, 'video.variants') as any[] | undefined
    if (topVariants) {
      coverUrl = (getPath(root, 'video.poster') as string) ?? ''
      videoUrl = pickBestMp4(topVariants)
    }
    // 仍无视频：收集图集
    if (!videoUrl) {
      for (const media of mediaDetails) {
        if (getPath(media, 'type') === 'photo') {
          const u = getPath(media, 'media_url_https') as string | undefined
          if (u) images.push({ url: u, live_photo_url: '' })
        }
      }
      if (images.length) coverUrl = images[0]!.url
    }
  }

  if (!videoUrl && images.length === 0) {
    throw new ParseError('PARSE_FAILED', '该推文中没有找到视频或图片')
  }

  return {
    author: {
      uid: (getPath(root, 'user.id_str') as string) ?? '',
      name: authorName || authorScreen,
      avatar: (getPath(root, 'user.profile_image_url_https') as string) ?? '',
    },
    title: (getPath(root, 'text') as string) ?? '',
    video_url: videoUrl,
    music_url: '',
    cover_url: coverUrl,
    images,
  }
}

/** 按分享链接解析 —— 对齐 Go twitter.parseShareUrl（t.co 短链先取重定向） */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  if (shareUrl.includes('t.co/')) {
    const r = await fetchWithRedirect(shareUrl, { redirect: 'manual', ua: UA_MOBILE })
    if (!r.location) throw new ParseError('PARSE_FAILED', '获取 t.co 重定向地址失败')
    shareUrl = r.location
  }
  return parseVideoId(extractTweetId(shareUrl))
}

registerParser('twitter', { urlParser: { parseShareUrl }, idParser: { parseVideoId } })
