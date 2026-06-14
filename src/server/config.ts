// src/server/config.ts

/** 应用配置（对齐 Go 环境变量名） */
export interface AppConfig {
  username: string
  password: string
  corsOrigins: string
  proxy: string
  version: string
}

/** 应用版本（对齐 Go cmd/version.go） */
export const APP_VERSION = '0.1.0'

let cfg: AppConfig = readConfig({})

/** 从 env 对象读取配置（对齐 Go 环境变量名） */
export function readConfig(env: Record<string, string | undefined>): AppConfig {
  return {
    username: env.PARSE_VIDEO_USERNAME ?? '',
    password: env.PARSE_VIDEO_PASSWORD ?? '',
    corsOrigins: env.CORS_ORIGINS ?? '*',
    proxy: env.PARSE_VIDEO_PROXY ?? '',
    version: APP_VERSION,
  }
}

/** adapter 启动时调用注入实际 env（Node=process.env, CF=c.env, Vercel=process.env） */
export function configure(env: Record<string, string | undefined>): void {
  cfg = readConfig(env)
}

/** 获取当前配置（全局模式，多运行时共用） */
export function getConfig(): AppConfig {
  return cfg
}

/** Basic Auth 是否启用（两个变量同时设置才启用，对齐 Go） */
export function basicAuthEnabled(): boolean {
  return cfg.username !== '' && cfg.password !== ''
}
