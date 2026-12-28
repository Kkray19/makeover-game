/**
 * ESLint flat config: TypeScript + React hooks rules, plus a local rule that every source file
 * starts with a JSDoc header containing `@author Krish Kowli`.
 *
 * @author Krish Kowli
 */
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const AUTHOR = '@author Krish Kowli';

/** Local rule: first thing in the file must be a `/** ... *\/` block that names the author. */
const fileHeader = {
  meta: {
    type: 'problem',
    schema: [],
    messages: { missing: `File must start with a JSDoc header that includes "${AUTHOR}".` },
  },
  create(context) {
    return {
      Program(node) {
        const text = context.sourceCode.text.replace(/^#!.*\n/, '');
        const match = /^\s*\/\*\*[\s\S]*?\*\//.exec(text);
        if (!match || !match[0].includes(AUTHOR)) {
          context.report({ node, loc: { line: 1, column: 0 }, messageId: 'missing' });
        }
      },
    };
  },
};

export default tseslint.config(
  { ignores: ['.local', 'dist/**', 'coverage/**', 'node_modules/**', 'docs/**', '.vite/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx,js,mjs}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { local: { rules: { 'file-header': fileHeader } }, 'react-hooks': reactHooks },
    rules: {
      'local/file-header': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
);
