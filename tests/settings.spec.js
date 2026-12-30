import { test, expect } from '@playwright/test';
import { SceneLibrary } from '../extension/library.js';
import { normalize, parameters } from '../extension/settings.js';

for (const [old, current] of [
  ['sun', 'acoustic'],
  ['mist', 'vinyl'],
  ['orbit', 'slowed'],
]) {
  test('migrates ' + old + ' to ' + current, () => {
    const library = new SceneLibrary({ library: { active: old } });
    expect(library.current.id).toBe(current);
    expect(library.settings.scene).toBe(current);
  });
}

test('migrates flat settings once and preserves the radio mix', () => {
  const settings = normalize({ scene: 'radio', radioMix: 89, mix: 27, drive: 85 });
  expect(settings.scenes.radio).toMatchObject({ mix: 89, drive: 85 });
  expect(settings.scenes.fire.mix).toBe(27);
  expect(normalize(settings)).toEqual(settings);
});

test('rejects non-finite controls and clamps speed and volume', () => {
  const values = parameters('slowed', { speed: -1, ambience: Infinity, mix: NaN });
  expect(values).toEqual({ ...parameters('slowed'), speed: 50 });
  expect(normalize({ volume: 240 }).volume).toBe(100);
  expect(normalize({ volume: NaN }).volume).toBe(90);
});

test('keeps changes and resets isolated by scene', () => {
  const library = new SceneLibrary({ scene: 'rain', scenes: { rain: { thunder: 82 } } });
  library.select('vinyl');
  expect(library.values).toHaveProperty('wear');
  library.values.ambience = 68;
  library.remember();
  library.select('rain');
  expect(library.values.thunder).toBe(82);
  library.reset();
  expect(library.values).toEqual(parameters('rain'));
  library.select('vinyl');
  expect(library.values.ambience).toBe(68);
});

test('saved scenes survive a reload, reset, rename and removal', () => {
  const library = new SceneLibrary();
  library.preview('rain', { echo: 54, bass: 4, thunder: 32 });
  library.save('Night train', false);
  const saved = new SceneLibrary(JSON.parse(JSON.stringify(library.settings)));
  expect(saved.current.name).toBe('Night train');
  expect(saved.values.echo).toBe(54);
  saved.values.echo = 100;
  saved.remember();
  saved.reset();
  expect(saved.values.echo).toBe(54);
  const first = saved.current.id;
  saved.save('Express', true);
  expect(saved.data.custom).toHaveLength(1);
  expect(saved.current.name).toBe('Express');
  saved.save('Second scene', false);
  expect(saved.remove('rain')).toBe(false);
  expect(saved.remove(first)).toBe(true);
  expect(saved.current.name).toBe('Second scene');
  saved.remove();
  expect(saved.current.id).toBe('rain');
  expect(saved.data.custom).toHaveLength(0);
});
