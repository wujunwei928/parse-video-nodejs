# 01 · 项目脚手架与工程配置

> **For agentic workers:** REQUIRED SUB-SKILL: 用 `superpowers:subagent-driven-development` 或 `superpowers:executing-plans` 执行。步骤用 `- [ ]` 跟踪。

**Goal:** 建立可 `pnpm install && pnpm test && pnpm typecheck` 通过的 TypeScript 项目骨架。

**Architecture:** 单包 + pnpm；TS strict；Vitest；prettier + eslint；目录按 spec 5.2 节分层预留。

**Tech Stack:** TypeScript 5 · Vitest · pnpm · prettier · eslint

---

### Task 1: 创建目录结构与 .gitignore

**Files:**
- Create: `.gitignore`
- Create（空目录占位）: `src/core/`, `src/parsers/`, `src/server/`, `src/adapters/`, `src/web/`, `test/`, `scripts/`

- [ ] **Step 1: 创建目录**

```bash
cd /code/parse-video-nodejs
mkdir -p src/core src/parsers src/server/routes src/server/middleware src/adapters src/web test/core test/parsers test/server test/fixtures scripts
```

- [ ] **Step 2: 写 .gitignore**

```gitignore
node_modules/
dist/
.wrangler/
.vercel/
coverage/
*.log
.DS_Store
.env
.env.local
```

写入 `/code/parse-video-nodejs/.gitignore`。

- [ ] **Step 3: 提交**

```bash
git add .gitignore
git commit -m "chore: add gitignore"
```

---

### Task 2: package.json

**Files:**
- Create: `package.json`

- [ ] **Step 1: 写 package.json**

```json
{
  "name": "parse-video-nodejs",
  "version": "0.1.0",
  "description": "视频去水印解析服务 - TypeScript 版（Cloudflare/Vercel/Node 多平台部署）",
  "type": "module",
  "engines": { "node": ">=18" },
  "scripts": {
    "dev": "tsx src/adapters/node.ts",
    "start": "node dist/adapters/node.js",
    "build": "tsc",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:coverage": "vitest run --coverage",
    "lint": "eslint .",
    "format": "prettier --write .",
    "deploy:cf": "wrangler deploy",
    "deploy:cf:dev": "wrangler dev"
  },
  "dependencies": {
    "hono": "^4.6.0",
    "ky": "^1.7.0"
  },
  "devDependencies": {
    "@cloudflare/workers-types": "^4.20240909.0",
    "@hono/node-server": "^1.13.0",
    "@types/node": "^22.0.0",
    "eslint": "^9.0.0",
    "prettier": "^3.3.0",
    "tsx": "^4.19.0",
    "typescript": "^5.6.0",
    "undici": "^6.20.0",
    "vitest": "^2.1.0",
    "wrangler": "^3.80.0"
  }
}
```

写入 `/code/parse-video-nodejs/package.json`。

> 版本号是写作时较新主版本，执行时若 `pnpm install` 报兼容问题可安装最新主版本。

- [ ] **Step 2: 提交**

```bash
git add package.json
git commit -m "chore: init package.json"
```

---

### Task 3: TypeScript 配置

**Files:**
- Create: `tsconfig.json`

- [ ] **Step 1: 写 tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022"],
    "types": ["node", "@cloudflare/workers-types"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": false,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": false,
    "declaration": false,
    "outDir": "dist",
    "rootDir": "."
  },
  "include": ["src/**/*.ts", "test/**/*.ts", "scripts/**/*.ts"],
  "exclude": ["node_modules", "dist"]
}
```

> `types` 同时含 `node` 与 `@cloudflare/workers-types`；adapter 文件用各自的类型环境，必要时在该文件顶部 `/// <reference types="@cloudflare/workers-types" />`。

- [ ] **Step 2: 提交**

```bash
git add tsconfig.json
git commit -m "chore: add tsconfig"
```

---

### Task 4: Vitest 配置 + 占位测试

**Files:**
- Create: `vitest.config.ts`
- Create: `test/smoke.test.ts`

- [ ] **Step 1: 写 vitest.config.ts**

```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    testTimeout: 10_000,
    hookTimeout: 10_000,
  },
})
```

- [ ] **Step 2: 写占位冒烟测试**

```ts
// test/smoke.test.ts
import { describe, it, expect } from 'vitest'

describe('smoke', () => {
  it('vitest 正常工作', () => {
    expect(1 + 1).toBe(2)
  })
})
```

- [ ] **Step 3: 安装依赖并运行测试**

```bash
pnpm install
pnpm test
```

Expected: 1 个测试通过。

- [ ] **Step 4: 类型检查**

```bash
pnpm typecheck
```

Expected: 无错误。

- [ ] **Step 5: 提交**

```bash
git add vitest.config.ts test/smoke.test.ts
git commit -m "chore: add vitest config and smoke test"
```

---

### Task 5: prettier + eslint 配置

**Files:**
- Create: `.prettierrc.json`
- Create: `eslint.config.js`

- [ ] **Step 1: 写 .prettierrc.json**

```json
{
  "semi": false,
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100,
  "tabWidth": 2
}
```

- [ ] **Step 2: 写 eslint.config.js**

```js
// eslint.config.js
import js from '@eslint/js'

export default [
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { console: 'readonly', fetch: 'readonly', URL: 'readonly' },
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
    },
    ignores: ['dist/', 'node_modules/', '.wrangler/', '.vercel/'],
  },
]
```

> 如 `pnpm lint` 报缺 `@eslint/js`，`pnpm add -D @eslint/js` 后重试。

- [ ] **Step 3: 验证 lint**

```bash
pnpm lint
```

Expected: 无 error（warning 可接受）。

- [ ] **Step 4: 提交**

```bash
git add .prettierrc.json eslint.config.js
git commit -m "chore: add prettier and eslint config"
```

---

### Task 6: README 骨架

**Files:**
- Create: `README.md`

- [ ] **Step 1: 写 README.md**

```markdown
# parse-video-nodejs

视频去水印解析服务（TypeScript 版），一套代码部署到 Cloudflare Workers / Vercel / Node。

基于 Go 版 `parse-video` 移植，HTTP API 行为与原版对齐。

## 开发

​```bash
pnpm install
pnpm dev          # 本地 Node 启动（默认 8080）
pnpm test         # 运行测试
pnpm typecheck    # 类型检查
​```

## 部署

- Cloudflare Workers: `pnpm deploy:cf`
- Vercel: 见 `vercel.json`
- Node: `pnpm build && pnpm start`

## 文档

- 设计文档: `docs/superpowers/specs/2026-06-14-parse-video-ts-design.md`
- 实施计划: `docs/superpowers/plans/2026-06-14-parse-video-ts/00-INDEX.md`
```

> 上面的 ``​``` `` 是 README 内代码围栏转义，实际写入时为普通三反引号。

- [ ] **Step 2: 提交**

```bash
git add README.md
git commit -m "docs: add README skeleton"
```

---

✅ **01 完成标志**：`pnpm install` 成功、`pnpm test` 通过冒烟测试、`pnpm typecheck` 无错、`pnpm lint` 无 error。
