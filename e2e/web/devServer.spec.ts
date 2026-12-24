import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { createServer } from 'vite';

// The other specs run the production build. The dev server bundles dependencies
// separately, with its own file resolution (vite.config.ts).
test('the dev server runs the app', async ({ page }, testInfo) => {
  const server = await createServer({
    configFile: fileURLToPath(new URL('../../vite.config.ts', import.meta.url)),
    root: fileURLToPath(new URL('../../web', import.meta.url)),
    // An empty cache makes every run bundle the dependencies.
    cacheDir: testInfo.outputPath('vite'),
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0 },
  });
  try {
    await server.listen();
    const url = server.resolvedUrls?.local[0];
    if (!url) throw new Error('The dev server has no local URL.');
    await page.goto(url);
    await expect(page.getByTestId('roundtrip-status')).toHaveText('passed');
  } finally {
    await server.close();
  }
});
