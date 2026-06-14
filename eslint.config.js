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
