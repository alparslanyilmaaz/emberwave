import { test, expect } from './browser.js';

test('rain stays continuous through quiet and opposite-phase audio', async ({ page }) => {
  await page.evaluate(async () => (await import('/tests/storm.js')).checkRainContinuity());
});

test('automatic thunder respects timing and peak limits', async ({ page }) => {
  await page.evaluate(async () => (await import('/tests/storm.js')).checkAutomaticThunder());
});

test('a strike is audible only after the lightning delay', async ({ page }) => {
  const strike = await page.evaluate(async () => (await import('/tests/storm.js')).renderStrike());
  expect(strike.early).toBe(false);
  expect(strike.audible).toBe(true);
});

test('pausing cancels pending thunder', async ({ page }) => {
  const strike = await page.evaluate(async () =>
    (await import('/tests/storm.js')).renderStrike(true),
  );
  expect(strike.silent).toBe(true);
});
