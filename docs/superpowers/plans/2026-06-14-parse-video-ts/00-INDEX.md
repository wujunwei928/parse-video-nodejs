# parse-video TS 版 · 实施计划索引

> **For agentic workers:** REQUIRED SUB-SKILL: 用 `superpowers:subagent-driven-development`（推荐）或 `superpowers:executing-plans` 按计划逐 task 执行。步骤用 `- [ ]` 复选框跟踪。

**Goal:** 把 Go 版 `parse-video` 视频去水印解析服务移植为 TypeScript，一套代码部署到 Cloudflare Workers / Vercel / Node，HTTP API 行为与 Go 版字节级对齐。

**Architecture:** 分层（`core` 运行时无关 ← `parsers` ← `server` Hono ← `adapters`）；核心解析是 fetch + 正则 + JSON 路径，无真签名；ky 处理常规请求，自研 `fetchWithRedirect` 处理精细重定向。

**Tech Stack:** TypeScript(strict) · Hono · ky · Vitest · pnpm · Node ≥18 · Cloudflare Workers / Vercel Edge

**Spec:** `docs/superpowers/specs/2026-06-14-parse-video-ts-design.md`
**源项目:** `/code/parse-video`（Go 版）

---

## 📂 计划文件与执行顺序

严格按编号顺序执行；每个文件产出的软件可独立测试。同一文件内 task 按顺序，跨文件按下面顺序。

| 序号 | 文件 | 内容 | 依赖 | 验收标志 |
|------|------|------|------|---------|
| 01 | `01-scaffold.md` | 脚手架 + 工程配置 | 无 | `pnpm test`、`pnpm typecheck` 通过 |
| 02 | `02-core-layer.md` | core 层（types/UA/url/errors/json-path/http） | 01 | core 单测全绿 |
| 03 | `03-parser-framework.md` | parser 契约 + 注册表 + 入口路由 | 02 | 框架单测全绿（stub parser） |
| 04 | `04-server-layer.md` | Hono server（config/response/middleware/routes/app） | 03 | server 集成测试全绿（mock parser） |
| 05 | `05-deploy-webui.md` | 三平台 adapter + Web UI 搬迁 + 部署配置 | 04 | 三平台本地启动成功 |
| 06 | `06-parsers-batch1-core.md` | 抖音、快手、小红书（难点） | 02,03,05 | 三平台端到端解析成功 |
| 07 | `07-parsers-batch2-mainstream.md` | B站/微博/西瓜/皮皮虾/微视/火山/最右（7） | 06 | 7 平台单测全绿 |
| 08 | `08-parsers-batch3-longtail.md` | 剩余 15 长尾平台 | 07 | 全 26 平台单测全绿 |

**执行顺序图：**

```
01 → 02 → 03 → 04 → 05 → 06 → 07 → 08
                                │
                          (06 打通端到端后，07/08 是机械扩展)
```

> 06 完成后已具备完整可部署服务（3 平台）。07/08 是纯增量平台，可并行或按需。

---

## 🌐 全局约定

**测试驱动（TDD）**：每个 task 先写失败测试 → 验证失败 → 写最小实现 → 验证通过 → 提交。

**测试命令**：
- 全量：`pnpm test`（vitest run，须 ≤60s，全程 mock fetch 不触网）
- 单文件：`pnpm test test/parsers/douyin.test.ts`
- watch：`pnpm test:watch`
- 类型：`pnpm typecheck`
- lint：`pnpm lint`

**提交规范**：Conventional Commits（`feat:` / `fix:` / `test:` / `docs:` / `chore:`）。每个 task 末尾单独提交。提交信息结尾附加：
```
Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>
```

**Fixture 策略**：真实页面快照存 `test/fixtures/<source>.(html|json)`；`scripts/fetch-fixtures.ts` 本地采集（不进 CI）；测试用 `vi.stubGlobal('fetch', ...)` 按 URL 返回 fixture。ky 与自研工具都基于 fetch，mock 一处覆盖全部。

**运行时铁律**：`core/` 零运行时依赖、不 import hono/node；依赖只能 `core ← parsers ← server ← adapters`。

**字段对齐**：JSON 响应字段名保持 snake_case，与 Go 版 `VideoParseInfo` 字节级一致。
