import { test as base, expect } from '@playwright/test';

// Serve only the fixture page, ES modules and sound clips, without opening a port.
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://localhost') return route.abort();
      if (url.pathname === '/') {
        return route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' });
      }
      if (!/^\/(extension|tests)\/[\w/-]+\.(js|ogg)$/.test(url.pathname)) return route.abort();
      return route.fulfill({ path: url.pathname.slice(1) });
    });
    // Repeat the same crackles and thunder intervals on every run.
    await page.addInitScript(() => {
      let seed = 173;
      Math.random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
    });
    await page.goto('http://localhost/');
    await use(page);
    expect(errors, 'Uncaught browser errors').toEqual([]);
  },
});

export { expect };
