// src/parsers/registry.ts
import type { ShareUrlParser, IdParser, PlatformParsers } from './contract'

/** 平台静态元数据（对齐 Go vars.go videoSourceInfoMapping） */
export interface PlatformMeta {
  source: string
  name: string
  domains: string[]
  supportsUrl: boolean
  supportsId: boolean
}

/** 运行时条目 = 元数据 + 可选 parser 实现 */
export interface PlatformEntry extends PlatformMeta {
  urlParser?: ShareUrlParser
  idParser?: IdParser
}

// 26 平台元数据（domains / supportsUrl / supportsId 严格对齐 Go vars.go）
export const PLATFORMS: PlatformEntry[] = [
  { source: 'douyin', name: '抖音', domains: ['v.douyin.com', 'www.iesdouyin.com', 'www.douyin.com'], supportsUrl: true, supportsId: true },
  { source: 'kuaishou', name: '快手', domains: ['v.kuaishou.com', 'www.kuaishou.com'], supportsUrl: true, supportsId: false },
  { source: 'zuiyou', name: '最右', domains: ['share.xiaochuankeji.cn'], supportsUrl: true, supportsId: false },
  { source: 'xigua', name: '西瓜视频', domains: ['v.ixigua.com'], supportsUrl: true, supportsId: true },
  { source: 'pipixia', name: '皮皮虾', domains: ['h5.pipix.com'], supportsUrl: true, supportsId: true },
  { source: 'weishi', name: '微视', domains: ['isee.weishi.qq.com'], supportsUrl: true, supportsId: true },
  { source: 'huoshan', name: '火山', domains: ['share.huoshan.com'], supportsUrl: true, supportsId: true },
  { source: 'lishipin', name: '梨视频', domains: ['www.pearvideo.com'], supportsUrl: true, supportsId: true },
  { source: 'pipigaoxiao', name: '皮皮搞笑', domains: ['h5.pipigx.com'], supportsUrl: true, supportsId: true },
  { source: 'quanmin', name: '度小视', domains: ['xspshare.baidu.com'], supportsUrl: true, supportsId: true },
  { source: 'huya', name: '虎牙', domains: ['v.huya.com'], supportsUrl: true, supportsId: true },
  { source: 'acfun', name: 'AcFun', domains: ['www.acfun.cn'], supportsUrl: true, supportsId: true },
  { source: 'weibo', name: '微博', domains: ['weibo.com'], supportsUrl: true, supportsId: true },
  { source: 'lvzhou', name: '绿洲', domains: ['weibo.cn'], supportsUrl: true, supportsId: true },
  { source: 'meipai', name: '美拍', domains: ['meipai.com'], supportsUrl: true, supportsId: true },
  { source: 'doupai', name: '逗拍', domains: ['doupai.cc'], supportsUrl: true, supportsId: true },
  { source: 'quanminkge', name: '全民K歌', domains: ['kg.qq.com'], supportsUrl: true, supportsId: true },
  { source: 'sixroom', name: '六间房', domains: ['6.cn'], supportsUrl: true, supportsId: true },
  { source: 'xinpianchang', name: '新片场', domains: ['xinpianchang.com'], supportsUrl: true, supportsId: false },
  { source: 'haokan', name: '好看视频', domains: ['haokan.baidu.com', 'haokan.hao123.com'], supportsUrl: true, supportsId: true },
  { source: 'redbook', name: '小红书', domains: ['www.xiaohongshu.com', 'xhslink.com'], supportsUrl: true, supportsId: false },
  { source: 'bilibili', name: '哔哩哔哩', domains: ['bilibili.com', 'b23.tv'], supportsUrl: true, supportsId: false },
  { source: 'twitter', name: 'X/Twitter', domains: ['x.com', 'twitter.com', 't.co'], supportsUrl: true, supportsId: true },
  { source: 'qqvideo', name: '腾讯视频', domains: ['v.qq.com'], supportsUrl: true, supportsId: true },
  { source: 'sohu', name: '搜狐视频', domains: ['tv.sohu.com', 'my.tv.sohu.com'], supportsUrl: true, supportsId: true },
  { source: 'cctv', name: '央视网', domains: ['tv.cctv.cn', 'tv.cctv.com'], supportsUrl: true, supportsId: true },
]

const bySource = new Map(PLATFORMS.map((p) => [p.source, p]))

/** 按 source 取条目 */
export function getEntryBySource(source: string): PlatformEntry | undefined {
  return bySource.get(source)
}

/** 按域名查找（strings.Contains 语义，对齐 Go parseVideoShareUrl 路由） */
export function findEntryByDomain(shareUrl: string): PlatformEntry | undefined {
  for (const entry of PLATFORMS) {
    if (entry.domains.some((d) => shareUrl.includes(d))) return entry
  }
  return undefined
}

/** 注入平台 parser 实现（06-08 每个 task 调用） */
export function registerParser(source: string, parsers: PlatformParsers): void {
  const entry = bySource.get(source)
  if (!entry) throw new Error(`未知平台 source: ${source}`)
  if (parsers.urlParser) entry.urlParser = parsers.urlParser
  if (parsers.idParser) entry.idParser = parsers.idParser
}
