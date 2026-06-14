// src/parsers/kuaishou.ts
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fetchWithRedirect, fetchText, getPath, ParseError } from '../core'
import type { VideoParseInfo, ImgInfo } from '../core/types'
import { UA_MOBILE } from '../core/user-agent'
import { registerParser } from './registry'

const ACCEPT =
  'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7'

/** 按分享链接解析 —— 对齐 Go kuaiShou.parseShareUrl */
async function parseShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  // 自定义重定向策略：仅当下一跳路径匹配 /short-video/{id} 时继续跟随
  const shareRes = await fetchWithRedirect(shareUrl, {
    ua: UA_MOBILE,
    redirect: (req) => /^\/short-video\/[^/]+\/?$/.test(new URL(req.url).pathname),
    extraHeaders: { Accept: ACCEPT },
  })
  // 停止后的 location（可能含 /fw/long-video/，统一替换为 /fw/photo/）
  let locationUrl = (shareRes.location ?? shareUrl).replace('/fw/long-video/', '/fw/photo/')

  const res = await fetchText(locationUrl, { ua: UA_MOBILE, extraHeaders: { Accept: ACCEPT } })
  const m = res.body.match(/window\.INIT_STATE\s*=\s*([\s\S]*?)<\/script>/)
  if (!m) throw new ParseError('PARSE_FAILED', 'parse video json info from html fail')
  const root: Record<string, any> = JSON.parse((m[1] ?? '').trim())

  // 遍历顶层节点，找含 result + photo 的那一个（Go: gjson.ParseBytes().Map() 遍历）
  let videoRes: any
  for (const v of Object.values(root)) {
    if (v && typeof v === 'object' && 'result' in (v as object) && 'photo' in (v as object)) {
      videoRes = v
      break
    }
  }
  if (!videoRes) throw new ParseError('PARSE_FAILED', 'parse video json fail')
  if (Number(getPath(videoRes, 'result')) !== 1) {
    throw new ParseError('PARSE_FAILED', `获取作品信息失败:result=${getPath(videoRes, 'result') ?? ''}`)
  }

  const data: any = getPath(videoRes, 'photo')

  // 图集：cdn + list 拼接
  const imageCdnHost: string = (getPath(data, 'ext_params.atlas.cdn.0') as string) ?? ''
  const imagesObjArr: string[] = (getPath(data, 'ext_params.atlas.list') as string[]) ?? []
  const images: ImgInfo[] = []
  if (imageCdnHost && imagesObjArr.length) {
    for (const item of imagesObjArr) {
      images.push({ url: `https://${imageCdnHost}/${item}`, live_photo_url: '' })
    }
  }

  return {
    author: {
      uid: '',
      name: (getPath(data, 'userName') as string) ?? '',
      avatar: (getPath(data, 'headUrl') as string) ?? '',
    },
    title: (getPath(data, 'caption') as string) ?? '',
    video_url: (getPath(data, 'mainMvUrls.0.url') as string) ?? '',
    music_url: '',
    cover_url: (getPath(data, 'coverUrls.0.url') as string) ?? '',
    images,
  }
}

registerParser('kuaishou', { urlParser: { parseShareUrl } })
