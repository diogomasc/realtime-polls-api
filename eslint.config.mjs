import js from '@eslint/js'
import { defineConfig } from 'eslint/config'
import tseslint from 'typescript-eslint'
import prettier from 'eslint-config-prettier'
import globals from 'globals'

export default defineConfig(
  { ignores: ['dist/**', 'coverage/**', 'drizzle/**', 'docs/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: globals.node } },
  prettier,
  {
    rules: {
      curly: ['error', 'all'],
      'lines-between-class-members': ['error', 'always'],
      'padding-line-between-statements': [
        'error',
        { blankLine: 'always', prev: '*', next: ['function', 'class'] },
        { blankLine: 'always', prev: '*', next: 'export' },
        { blankLine: 'always', prev: ['import', 'function', 'class'], next: '*' },
        { blankLine: 'any', prev: 'import', next: 'import' },
      ],
    },
  },
)
