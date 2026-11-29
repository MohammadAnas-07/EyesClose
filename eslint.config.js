import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const NO_NETWORK = 'Form and letter code must not make network calls.';
const bannedGlobals = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'].map((name) => ({ name, message: NO_NETWORK }));
const bannedProperties = [
  { object: 'navigator', property: 'sendBeacon', message: NO_NETWORK },
  { object: 'window', property: 'fetch', message: NO_NETWORK },
  { object: 'globalThis', property: 'fetch', message: NO_NETWORK },
];

/** The one file allowed to call fetch: the waitlist form, which posts to our own /api/waitlist. web/src/network-rule.test.ts keeps it that way. */
export const NETWORK_EXCEPTION = 'web/public/waitlist.js';

export default tseslint.config(
  { ignores: ['**/dist', '**/coverage', '**/node_modules', 'docs/**', '.claude/**', '.agents/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  {
    files: ['web/public/**/*.js'],
    languageOptions: { globals: globals.browser, sourceType: 'script' },
  },
  {
    files: ['server/**/*.{ts,mjs}', 'api/**/*.ts', '*.js', '*.config.{js,ts}', 'scripts/**/*.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    // Privacy rule: form, letter and help code, and the plain page scripts, must never make network calls.
    files: ['web/src/features/form/**', 'web/src/features/letters/**', 'web/src/features/help/**', 'web/public/**/*.js'],
    // Tests only spy on these APIs to prove the form never calls them.
    ignores: ['**/*.test.{ts,tsx}', NETWORK_EXCEPTION],
    rules: {
      'no-restricted-globals': ['error', ...bannedGlobals],
      'no-restricted-properties': ['error', ...bannedProperties],
    },
  },
  {
    // The exception: fetch only. Everything else stays banned.
    files: [NETWORK_EXCEPTION],
    rules: {
      'no-restricted-globals': ['error', ...bannedGlobals.filter((g) => g.name !== 'fetch')],
      'no-restricted-properties': ['error', ...bannedProperties.filter((p) => p.object === 'navigator')],
    },
  },
);
