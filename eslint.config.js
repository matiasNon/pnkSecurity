'use strict';
const js = require('@eslint/js');
const globals = require('globals');
const security = require('eslint-plugin-security');
const react = require('eslint-plugin-react');
const reactHooks = require('eslint-plugin-react-hooks');

module.exports = [
  { ignores: ['node_modules/', 'frontend/public/vendors/', 'frontend/dist/', 'frontend/node_modules/', 'reports/', 'coverage/', 'test-results/', 'playwright-report/'] },
  js.configs.recommended,
  // SAST ligero (CWE: inyeccion, regex inseguras, eval, rutas dinamicas): se ejecuta en el filtro de seguridad de Jenkins.
  security.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'commonjs',
      globals: { ...globals.node, ...globals.jest },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_|^next$' }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      // Las expresiones con caracteres de control son intencionales: sanean entradas (NUL, secuencias de control).
      'no-control-regex': 'off',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-console': ['warn', { allow: ['warn', 'error', 'log'] }],
    },
  },
  // Frontend: interfaz React (modulos ES + JSX), compilada con Vite. react/jsx-uses-vars marca como usados los componentes
  // que solo aparecen en JSX; react/no-danger prohibe dangerouslySetInnerHTML (ASVS V1.2: nada de HTML en crudo).
  {
    files: ['frontend/src/**/*.{js,jsx}', 'frontend/vite.config.js'],
    plugins: { react, 'react-hooks': reactHooks },
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node, ...globals.vitest },
    },
    settings: { react: { version: '19' } },
    rules: {
      'react/jsx-uses-vars': 'error',
      'react/jsx-uses-react': 'off',
      'react/no-danger': 'error',
      'react/jsx-key': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  // Pagina de estado del backend (script clasico del navegador).
  {
    files: ['src/estado/**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'script', globals: { ...globals.browser } },
  },
];
