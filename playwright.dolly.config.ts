import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// Supplemental deterministic physical-host regression; the existing default
// browser inventory remains unchanged and never discovers tests/dolly.
export default defineConfig({
  ...base,
  testDir: './tests/dolly',
  outputDir: './test-results-dolly',
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report-dolly', open: 'never' }],
  ],
});
