import { defineConfig, devices } from '@playwright/test';
import { getEffectiveCredentials, getEnvironmentConfig, printExecutionSummary } from './src/config/environments';

printExecutionSummary('publish');
const environment = getEnvironmentConfig();
const credentials = getEffectiveCredentials();
const httpCredentials = { username: credentials.basicAuthUsername, password: credentials.basicAuthPassword, origin: environment.baseUrl };

export default defineConfig({
  testDir: './tests',
  testMatch: 'publishing-regression.spec.ts',
  outputDir: 'test-results/publishing-playwright',
  timeout: environment.tier === 'stage' ? 600_000 : 180_000,
  retries: 0,
  workers: 1,
  fullyParallel: false,
  globalSetup: './src/publishing/global-setup.ts',
  reporter: [
    ['list'],
    ['./src/reporting/publishing-regression-reporter.ts'],
    ['html', { open: 'never' }],
  ],
  use: {
    baseURL: environment.baseUrl,
    httpCredentials,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
  projects: [
    {
      name: 'publishing-chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
