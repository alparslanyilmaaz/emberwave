import { effects } from '../extension/settings.js';
import { test, expect } from './browser.js';

async function checkScene(page, scene, warning = '') {
  const result = await page.evaluate(async (id) => {
    const { renderScene } = await import('/tests/audio.js');
    return renderScene(id);
  }, scene);
  expect(result.warning).toBe(warning);
  expect(result.states).toEqual([false, false, true, true, true, false]);
  expect(result.finite).toBe(true);
  expect(result.before).toBe(0);
  expect(result.playing).toBeGreaterThan(0.02);
  expect(result.tail).toBeGreaterThan(0.0001);
  expect(result.after).toBeLessThan(0.0001);
}

for (const [id, effect] of effects) {
  test(effect.label + ' plays, survives a short gap and fades', async ({ page }) => {
    await checkScene(page, id);
  });
}

test('rain uses a synthetic fallback when the loop is missing', async ({ page }) => {
  await page.route('**/rain.ogg', (route) => route.abort());
  await checkScene(page, 'rain', 'Using backup rain.');
});

test('rain continues when all thunder clips are missing', async ({ page }) => {
  await page.route(/\/(overhead|strike|thunder)\.ogg$/, (route) => route.abort());
  await checkScene(page, 'rain', 'Thunder unavailable.');
});

test('Campfire falls back when flame and log recordings are missing', async ({ page }) => {
  await page.route(/\/(flames|logs)\.ogg$/, (route) => route.abort());
  await checkScene(page, 'fire', 'Using backup fire audio.');
});

test('Acoustic reflects the first note into the opposite channel', async ({ page }) => {
  await page.evaluate(async () => (await import('/tests/audio.js')).checkReflections());
});

test('Slowed + Reverb produces a stereo tail', async ({ page }) => {
  await page.evaluate(async () => (await import('/tests/audio.js')).checkReverb());
});

test('volume can mute and restore live audio', async ({ page }) => {
  await page.evaluate(async () => (await import('/tests/audio.js')).checkVolume());
});

test('switches scenes and adjusts every control after invalid samples', async ({ page }) => {
  await page.evaluate(async () => (await import('/tests/audio.js')).checkSwitching());
});

for (const level of [0.05, 0.2, 0.6]) {
  test('radio distortion increases with drive at input level ' + level, async ({ page }) => {
    const [low, medium, high] = await page.evaluate(async (input) => {
      const { measureDistortion } = await import('/tests/audio.js');
      return Promise.all([0, 78, 100].map((drive) => measureDistortion(drive, input)));
    }, level);
    expect(medium).toBeGreaterThan(low);
    expect(high).toBeGreaterThan(medium);
  });
}
