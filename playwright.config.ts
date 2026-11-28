import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  workers: 2,
  timeout: 45_000,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4182/workbench/', acceptDownloads: true, trace: 'retain-on-failure' },
  webServer: {
    command: 'node tests/support/serve-build.mjs',
    url: 'http://127.0.0.1:4182/workbench/', timeout: 15_000, reuseExistingServer: false,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'edge', use: { ...devices['Desktop Edge'], channel: 'msedge' } },
    { name: 'mobile', use: { ...devices['iPhone 13'] } },
  ],
})
