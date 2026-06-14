// src/parsers/index.ts
import { matchUrlFromString, ParseError, ErrCodes } from '../core'
import type { VideoParseInfo, BatchParseItem } from '../core/types'
import { findEntryByDomain, getEntryBySource } from './registry'

/**
 * 按分享链接解析（对齐 Go parser.go ParseVideoShareUrl）
 * 域名匹配用 includes 语义。
 */
export async function parseVideoShareUrl(shareUrl: string): Promise<VideoParseInfo> {
  const entry = findEntryByDomain(shareUrl)
  if (!entry) {
    throw new ParseError(ErrCodes.UnsupportedURL, `share url [${shareUrl}] not have source config`)
  }
  if (!entry.urlParser) {
    throw new ParseError(ErrCodes.ParseFailed, `source ${entry.source} parser 尚未注册`)
  }
  return entry.urlParser.parseShareUrl(shareUrl)
}

/** 从分享文案正则提取 URL 后解析（对齐 Go ParseVideoShareUrlByRegexp） */
export async function parseVideoShareUrlByRegexp(shareMsg: string): Promise<VideoParseInfo> {
  const url = matchUrlFromString(shareMsg)
  return parseVideoShareUrl(url)
}

/** 按 source + videoId 解析（对齐 Go ParseVideoId） */
export async function parseVideoId(source: string, videoId: string): Promise<VideoParseInfo> {
  if (!videoId || !source) throw new ParseError(ErrCodes.MissingParameter, 'video id or source is empty')
  const entry = getEntryBySource(source)
  if (!entry) throw new ParseError(ErrCodes.UnsupportedSource, `未知的平台: ${source}`)
  if (!entry.supportsId) throw new ParseError(ErrCodes.IDParseNotSupported, '该平台暂不支持视频 ID 解析')
  if (!entry.idParser) throw new ParseError(ErrCodes.ParseFailed, `source ${source} parser 尚未注册`)
  return entry.idParser.parseVideoId(videoId)
}

/** 批量按 ID 解析（对齐 Go BatchParseVideoId，Promise.all 并发） */
export async function batchParseVideoId(
  source: string,
  videoIds: string[],
): Promise<Map<string, BatchParseItem>> {
  const results = await Promise.all(
    videoIds.map(
      async (id): Promise<[string, BatchParseItem]> => {
        try {
          const info = await parseVideoId(source, id)
          return [id, { info }]
        } catch (e) {
          return [id, { error: e }]
        }
      },
    ),
  )
  return new Map(results)
}

// 桶导出 registry（供 server / 各平台注册使用）
export * from './registry'
export * from './contract'
