import { defineConfig, devices } from '@playwright/test';

/**
 * E2E-тесты поднимаются против уже запущенных сервера (http://localhost:6600)
 * и клиента (http://localhost:5173).
 *
 * Локально можно указать свой Chromium:
 *   $env:PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH="C:\...\chrome.exe"
 * В CI достаточно `npx playwright install chromium`.
 *
 * Флаги с фейковым микрофоном нужны для теста записи голосовых сообщений.
 */
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;

export default defineConfig({
  testDir: './e2e',
  timeout: 75_000,
  expect: { timeout: 12_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:5173',
    locale: 'ru-RU',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    permissions: ['microphone'],
    launchOptions: {
      ...(executablePath ? { executablePath } : {}),
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
    },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
});
