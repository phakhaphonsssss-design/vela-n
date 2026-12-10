import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// Smoke-run the same E2E suite against the deployed site (no local server).
// Usage: PROD_URL=https://vela-n.vercel.app npx playwright test -c playwright.prod.config.ts
// Tests only touch the throwaway browser profile (localStorage/IndexedDB), never sign in.
const url = process.env.PROD_URL || 'https://vela-n.vercel.app';

export default defineConfig({
  ...base,
  retries: 0,
  use: { ...base.use, baseURL: url },
  webServer: undefined,
});
