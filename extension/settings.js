import { SlowedEffect } from './effects/slowed.js';
import { CampfireEffect } from './effects/fire.js';
import { RadioEffect } from './effects/radio.js';
import { StormEffect } from './effects/rain.js';
import { VinylEffect } from './effects/vinyl.js';
import { AcousticEffect } from './effects/acoustic.js';
import { range } from './effects/base.js';

export const toneControls = {
  bass: range('Bass', 0, -9, 9, ' dB'),
  treble: range('Treble', 0, -9, 9, ' dB'),
  echo: range('Echo', 0),
};

export const effects = new Map();
for (const Effect of [CampfireEffect, RadioEffect, StormEffect, VinylEffect, AcousticEffect, SlowedEffect]) {
  if (effects.has(Effect.id)) throw new Error('Duplicate effect: ' + Effect.id);
  effects.set(Effect.id, Effect);
}

function number(value, fallback, min, max) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

export function parameters(id, values = {}) {
  const result = {};
  for (const [key, spec] of Object.entries({ ...effects.get(id).controls, ...toneControls })) {
    const value = number(values?.[key], spec.initial, spec.min, spec.max);
    result[key] = spec.min + Math.round((value - spec.min) / spec.step) * spec.step;
  }
  return result;
}

// Migrate the flat 1.1 settings once. Never share parameter objects across scenes.
export function normalize(raw = {}) {
  const scene = effects.has(raw?.scene) ? raw.scene : effects.keys().next().value;
  const scenes = {};
  for (const id of effects.keys()) {
    const legacy = id === 'radio' ? { ...raw, mix: raw?.radioMix } : raw;
    scenes[id] = parameters(id, raw?.scenes ? raw.scenes[id] : legacy);
  }
  return {
    scene, scenes,
    volume: number(raw?.volume, 90, 0, 100),
    adapt: typeof raw?.adapt === 'boolean' ? raw.adapt : true,
    continuousRain: raw?.continuousRain === true,
  };
}
