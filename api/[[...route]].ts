// api/[[...route]].ts
/**
 * Vercel 约定入口：api/ 下的文件作为 Serverless/Edge function。
 * [[...route]] 是 catch-all 路由，匹配所有 /api/* 及其他未由静态资源处理的路径。
 *
 * 直接重导出 Vercel adapter 的 default（即 createApp() 生成的 Hono app）。
 * 静态资源由 public/（build:web 拷贝自 src/web）经 Vercel CDN 直服，不经过此 function。
 */
export { default } from '../src/adapters/vercel'
