# parse-video-nodejs

视频去水印解析服务（TypeScript 版），一套代码部署到 Cloudflare Workers / Vercel / Node。

基于 Go 版 `parse-video` 移植，HTTP API 行为与原版对齐。

## 开发

```bash
pnpm install
pnpm dev          # 本地 Node 启动（默认 8080）
pnpm test         # 运行测试
pnpm typecheck    # 类型检查
```

## 部署

- Cloudflare Workers: `pnpm deploy:cf`
- Vercel: 见 `vercel.json`
- Node: `pnpm build && pnpm start`

## 文档

- 设计文档: `docs/superpowers/specs/2026-06-14-parse-video-ts-design.md`
- 实施计划: `docs/superpowers/plans/2026-06-14-parse-video-ts/00-INDEX.md`
