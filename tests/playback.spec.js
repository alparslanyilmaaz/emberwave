import { test, expect } from './browser.js';

test('slows a new player, ignores muted media and restores speed and pitch', async ({ page }) => {
  const states = await page.evaluate(async () => {
    const { setPageSpeed } = await import('/extension/playback.js');
    const player = document.createElement('audio');
    Object.defineProperty(player, 'paused', { value: false });
    player.playbackRate = 1.25;
    player.muted = true;
    const read = () => [player.playbackRate, player.preservesPitch];
    setPageSpeed(0.85);
    document.body.append(player);
    player.dispatchEvent(new Event('play'));
    const muted = read();
    player.muted = false;
    player.dispatchEvent(new Event('play'));
    const playing = read();
    setPageSpeed(0.73);
    const changed = read();
    setPageSpeed(null);
    player.dispatchEvent(new Event('play'));
    return { muted, playing, changed, restored: read() };
  });
  expect(states).toEqual({
    muted: [1.25, true],
    playing: [0.85, false],
    changed: [0.73, false],
    restored: [1.25, true],
  });
});
