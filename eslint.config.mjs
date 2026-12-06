import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    '.next/**',
    '.venv-analysis/**',
    '.backups/**',
    'reels/**',
    'research/.venv/**',
    'research/.cache/**',
    'node_modules/**',
    'public/mediapipe/**',
    'next-env.d.ts',
    'playwright-report/**',
    'test-results/**',
  ]),
  { rules: { 'react-hooks/set-state-in-effect': 'off', 'react-hooks/refs': 'off' } },
]);
