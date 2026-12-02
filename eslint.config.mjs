import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import nextVitals from 'eslint-config-next/core-web-vitals'
import prettier from 'eslint-config-prettier'

export default tseslint.config(
  {
    ignores: [
      '.next',
      'coverage',
      'playwright-report',
      'test-results',
      'next-env.d.ts',
      'src/lib/haatbase/schema.d.ts',
      'src/components/ui',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  ...nextVitals,
  {
    files: ['**/*.{ts,tsx,mjs}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  { rules: { '@next/next/no-html-link-for-pages': 'off' } },
  prettier,
)
