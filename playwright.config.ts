import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  outputDir: './out/playwright',
  use: { baseURL: process.env.LANTERNWAKE_URL ?? 'http://127.0.0.1:4192', screenshot: 'only-on-failure' },
  webServer: process.env.LANTERNWAKE_URL ? undefined : {
    command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4192 --strictPort',
    url: 'http://127.0.0.1:4192',
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--enable-unsafe-swiftshader'] } } },
    { name: 'mobile', use: { ...devices['Pixel 7'], launchOptions: { args: ['--enable-unsafe-swiftshader'] } } },
  ],
});
