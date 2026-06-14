// src/parsers/douyin.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchText, fetchWithRedirect, getPath, ParseError } from '../core'
import type { VideoParseInfo, ImgInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser, getEntryBySource } from './registry'

const UA = UA_MOBILE

/** 随机字母数字串（a_bogus 是随机串，非签名）—— 对齐 Go randSeq */
function randSeq(n: number): string {
  const letters = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
  let s = ''
  for (let i = 0; i < n; i++) s += letters[Math.floor(Math.random() * letters.length)]
  return s
}

/** 固定位数随机数字（前导零）—— 对齐 Go generateFixedLengthNumericID */
function randomNumericId(length: number): string {
  let s = ''
  for (let i = 0; i < length; i++) s += Math.floor(Math.random() * 10)
  return s
}

/** 正则提取 canonical link（Workers 无 DOM 环境）—— 对齐 Go getCanonicalFromHTML */
function extractCanonical(html: string): string {
  const tag = html.match(/<link[^>]*\brel=["']canonical["'][^>]*>/i)
  if (!tag) return ''
  const href = tag[0].match(/\bhref=["']([^"']+)["']/i)
  return href?.[1] ?? ''
}

/** 优先非 webp 图片 URL —— 对齐 Go getNoWebpUrl */
function pickNonWebp(urls: string[]): string {
  const found = urls.find((u) => !u.includes('.webp'))
  return found ?? urls[0] ?? ''
}

/** 从 URL 路径解析 videoId —— 对齐 Go parseVideoIdFromPath */
function parseVideoIdFromPath(urlPath: string): string {
  const u = new URL(urlPath)
  const modalId = u.searchParams.get('modal_id')
  if (modalId) return modalId
  const parts = u.pathname.replace(/^\/|\/$/g, '').split('/')
  return parts.length > 0 ? (parts[parts.length - 1] ?? '') : ''
}

/** 按视频 ID 解析 —— 对齐 Go douYin.parseVideoID */
async function parseVideoId(videoId: string): Promise<VideoParseInfo> {
  const reqUrl = `https://www.iesdouyin.com/share/video/${videoId}`
  const res = await fetchText(reqUrl, { ua: UA })
  const body = res.body

  let isNote = false
  const canonical = extractCanonical(body)
  if (canonical.includes('/note/')) isNote = true

  let jsonStr = ''
  let data: any

  if (isNote) {
    // 图集：走 slidesinfo API（a_bogus 随机串，非签名）
    const webId = '75' + randomNumericId(15)
    const aBogus = randSeq(64)
    const slideUrl = `https://www.iesdouyin.com/web/api/v2/aweme/slidesinfo/?reflow_source=reflow_page&web_id=${webId}&device_id=${webId}&aweme_ids=%5B${videoId}%5D&request_source=200&a_bogus=${aBogus}`
    const slideRes = await fetchText(slideUrl, { ua: UA })
    jsonStr = slideRes.body
    data = getPath(JSON.parse(jsonStr), 'aweme_details.0')
    if (!data) isNote = false
  }

  if (!isNote) {
    // 视频：抠 window._ROUTER_DATA
    const m = body.match(/window\._ROUTER_DATA\s*=\s*([\s\S]*?)<\/script>/)
    if (!m) throw new ParseError('PARSE_FAILED', 'parse video json info from html fail')
    jsonStr = (m[1] ?? '').trim()
    data = getPath(JSON.parse(jsonStr), 'loaderData.video_(id)/page.videoInfoRes.item_list.0')
  }

  if (!data) {
    const filterObj = getPath(
      JSON.parse(jsonStr),
      `loaderData.video_(id)/page.videoInfoRes.filter_list.#(aweme_id=="${videoId}")`,
    )
    throw new ParseError(
      'PARSE_FAILED',
      `get video info fail: ${getPath(filterObj, 'filter_reason') ?? ''} - ${getPath(filterObj, 'detail_msg') ?? ''}`,
    )
  }

  // 图集图片
  const imagesObjArr: any[] = (getPath(data, 'images') as any[]) ?? []
  const images: ImgInfo[] = []
  for (const item of imagesObjArr) {
    const urlList: string[] = (getPath(item, 'url_list') as string[]) ?? []
    const imageUrl = pickNonWebp(urlList)
    if (imageUrl) {
      images.push({
        url: imageUrl,
        live_photo_url: (getPath(item, 'video.play_addr.url_list.0') as string) ?? '',
      })
    }
  }

  // 视频地址（非图集场景）
  let videoUrl = ''
  if (!isNote) {
    videoUrl = ((getPath(data, 'video.play_addr.url_list.0') as string) ?? '').replace(/playwm/g, 'play')
  }
  // 图集时 music 是音频；视频时 music 不是音频、置空
  let musicUrl = (getPath(data, 'video.play_addr.uri') as string) ?? ''
  if (images.length > 0) videoUrl = ''
  else musicUrl = ''

  const coverList: string[] = (getPath(data, 'video.cover.url_list') as string[]) ?? []
  const coverUrl = pickNonWebp(coverList)

  const info: VideoParseInfo = {
    author: {
      uid: (getPath(data, 'author.sec_uid') as string) ?? '',
      name: (getPath(data, 'author.nickname') as string) ?? '',
      avatar: (getPath(data, 'author.avatar_thumb.url_list.0') as string) ?? '',
    },
    title: (getPath(data, 'desc') as string) ?? '',
    video_url: videoUrl,
    music_url: musicUrl,
    cover_url: coverUrl,
    images,
  }

  // 视频 URL 取 302 真实地址（图集时 video_url 为空，不处理）—— 对齐 Go getRedirectUrl
  if (info.video_url) {
    const r = await fetchWithRedirect(info.video_url, { redirect: 'manual', ua: UA })
    if (r.location) info.video_url = r.location
  }

  if (!info.video_url && info.images.length === 0) {
    throw new ParseError('PARSE_FAILED', '没有作品')
  }
  return info
}

/** 按分享链接解析 —— 对齐 Go douYin.parseShareUrl */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const host = new URL(shareUrl).host
  if (host === 'www.iesdouyin.com' || host === 'www.douyin.com') {
    // PC 网页端链接
    return parseVideoId(parseVideoIdFromPath(shareUrl))
  }
  if (host === 'v.douyin.com') {
    // App 分享短链：禁用自动重定向，取首跳 location
    const r = await fetchWithRedirect(shareUrl, { redirect: 'manual', ua: UA })
    const location = r.location
    if (!location) throw new ParseError('PARSE_FAILED', '无法获取抖音重定向地址')
    const videoId = parseVideoIdFromPath(location)
    if (!videoId) throw new ParseError('PARSE_FAILED', 'parse video id from share url fail')
    // 重定向到西瓜 → 委托 xigua（07 接入后生效；06 阶段该分支抛错）
    if (location.includes('ixigua.com')) {
      const xigua = getEntryBySource('xigua')?.idParser
      if (xigua) return xigua.parseVideoId(videoId)
      throw new ParseError('PARSE_FAILED', 'xigua parser 尚未注册')
    }
    return parseVideoId(videoId)
  }
  throw new ParseError('PARSE_FAILED', `douyin not support this host: ${host}`)
}

registerParser('douyin', {
  urlParser: { parseShareUrl },
  idParser: { parseVideoId },
})
