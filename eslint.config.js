// https://docs.expo.dev/guides/using-eslint/
// ESLint flat config — Expo SDK 57 / ESLint 9
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const tsPlugin = require('@typescript-eslint/eslint-plugin');

module.exports = defineConfig([
  // Global ignores — must be a standalone entry in ESLint 9 flat config
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      '.expo/**',
      'android/**',
      'ios/**',
      // Node build/CLI utilities — console output is their job.
      'scripts/**',
      // macOS sidecar files, created because the drive is not HFS+
      '**/._*',
    ],
  },
  expoConfig,
  {
    // The expo flat preset lints TS but does not register the plugin under this
    // namespace, so we register it here to use its rules below.
    plugins: { '@typescript-eslint': tsPlugin },
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      // No console.log in production code (warn/error are allowed).
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
]);
