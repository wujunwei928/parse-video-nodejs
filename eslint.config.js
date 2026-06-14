// eslint.config.js
import js from '@eslint/js'

export default [
  // 全局忽略（flat config：独立 ignores 对象才对所有 config 生效）
  {
    ignores: [
      'dist/',
      'node_modules/',
      '.wrangler/',
      '.vercel/',
      'public/', // Vercel 构建产物（build:web 拷贝自 src/web）
      'src/web/', // 浏览器静态资源（原样搬迁自 Go 项目，非 TS 源码）
    ],
  },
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
  },
]
