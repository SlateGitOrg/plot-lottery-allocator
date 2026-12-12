import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', '.tmp', 'coverage'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['src/client/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  {
    files: ['src/server/**/*.ts', 'src/core/**/*.ts', 'scripts/**/*.ts', 'test/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.node },
  },
  {
    // The core is pure domain logic: no web framework, database driver or UI imports.
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: ['express', 'mongodb', 'react', 'react-dom', 'zod'].map((name) => ({
            name,
            message: 'src/core must stay free of framework and driver dependencies.',
          })),
          patterns: [
            {
              group: ['**/server/**', '**/client/**'],
              message: 'src/core must not import the server or client.',
            },
          ],
        },
      ],
    },
  },
  {
    // The browser bundle must never pull in node:crypto through the core's hashing modules.
    files: ['src/client/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/core/lottery*', '**/core/round*', '**/core/da*', '**/core/boston*'],
              message: 'Import only types from the core in the browser bundle.',
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },
);
