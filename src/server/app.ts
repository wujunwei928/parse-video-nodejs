// src/server/app.ts
import { Hono } from 'hono'
import { corsMiddleware } from './middleware/cors'
import { basicAuthMiddleware } from './middleware/basic-auth'
import { loggerMiddleware } from './middleware/logger'
import { sendError } from './response'
import { ErrCodes } from '../core/errors'
import { getConfig } from './config'
import { meta } from './routes/meta'
import { v1 } from './routes/v1'
import { legacy } from './routes/legacy'

// 副作用 import：触发 parser 注册（06 batch1：抖音/快手/小红书）
// 07 batch2：B站/微博/西瓜/皮皮虾/微视/火山/最右
// 08 的平台同样在此追加。
import '../parsers/douyin'
import '../parsers/kuaishou'
import '../parsers/redbook'
import '../parsers/bilibili'
import '../parsers/weibo'
import '../parsers/xigua'
import '../parsers/pipixia'
import '../parsers/weishi'
import '../parsers/huoshan'
import '../parsers/zuiyou'

/**
 * 创建 Hono app。中间件栈（对齐 Go serve.go，去掉限流）：
 *   onError(全局兜底) → CORS → Logger → BasicAuth → 路由
 * BasicAuth 豁免：/、/api/v1/health、/api/v1/platforms
 *
 * 泛型 E 用于绑定运行时 env 类型（如 CF Workers 的 { Bindings: Env }），
 * 默认空对象，不影响 Node/Vercel 等无 Bindings 场景。
 */
export function createApp<E extends object = object>(): Hono<E> {
  const app = new Hono<E>()
  const cfg = getConfig()

  // 全局错误兜底（替代 Go recoveryMiddleware）：所有未捕获错误 → 500 INTERNAL_ERROR
  app.onError((err, c) => {
    console.error(err)
    return sendError(c, 500, ErrCodes.Internal, '服务器内部错误')
  })

  app.use('*', corsMiddleware(cfg.corsOrigins))
  app.use('*', loggerMiddleware())
  app.use(
    '*',
    basicAuthMiddleware(cfg.username, cfg.password, new Set(['/', '/api/v1/health', '/api/v1/platforms'])),
  )

  // 路由挂载
  app.route('/api/v1', meta)
  app.route('/api/v1', v1)
  app.route('/video', legacy)

  return app
}

/** 模块级单例（adapter 共用） */
export const app = createApp()
