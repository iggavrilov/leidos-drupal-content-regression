import { defineConfig, devices } from '@playwright/test';
import { getEffectiveCredentials, getEnvironmentConfig, printExecutionSummary } from './src/config/environments';
import { assertExplicitNonProductionEnvironment } from './src/config/write-safety';

assertExplicitNonProductionEnvironment();
printExecutionSummary('content');
const environment = getEnvironmentConfig();
const credentials = getEffectiveCredentials();
const httpCredentials = { username: credentials.basicAuthUsername, password: credentials.basicAuthPassword, origin: environment.baseUrl };

const orderedProjects = [
  ['01-basic-page', 'basic-page-crud.spec.ts'],
  ['02-landing-page', 'landing-page-crud.spec.ts'],
  ['03-statistic', 'statistic-crud.spec.ts'],
  ['04-author', 'author-crud.spec.ts'],
  ['05-insight-external', 'insight-external-crud.spec.ts'],
  ['06-insight', 'insight-crud.spec.ts'],
  ['07-insight-search', 'insight-search-crud.spec.ts'],
] as const;

export default defineConfig({
  testDir: './tests',
  outputDir: 'test-results/content-regression-playwright',
  timeout: 180_000,
  retries: 0,
  workers: 1,
  fullyParallel: false,
  globalSetup: './src/content/global-setup.ts',
  reporter: [
    ['list'],
    ['./src/reporting/content-regression-reporter.ts'],
    ['html', { open: 'never' }],
  ],
  use: {
    baseURL: environment.baseUrl,
    httpCredentials,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
  projects: orderedProjects.map(([name, testFile], index) => ({
    name,
    testMatch: testFile,
    dependencies: index === 0 ? [] : [orderedProjects[index - 1][0]],
    use: { ...devices['Desktop Chrome'] },
  })),
});
