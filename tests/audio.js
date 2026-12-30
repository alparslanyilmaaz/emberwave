import { AudioEngine } from '../extension/engine.js';
import { normalize, effects } from '../extension/settings.js';

export async function checkReverb() {
  const rate = 44100;
  const ctx = new OfflineAudioContext(2, 4 * rate, rate);
  const src = ctx.createBufferSource();
  src.buffer = ctx.createBuffer(1, 1, rate);
  src.buffer.getChannelData(0)[0] = 0.5;
  new AudioEngine(ctx, src, { scene: 'slowed' });
  src.start(0.3);
  const result = await ctx.startRendering();
  const tails = [0, 1].map((i) => result.getChannelData(i).slice(rate, 2 * rate));
  if (
    !tails.every((tail) => tail.some((x) => Math.abs(x) > 0.00001)) ||
    !tails[0].some((x, i) => x !== tails[1][i])
  )
    throw Error('Missing stereo reverb');
}

export async function renderScene(scene) {
  const ctx = new OfflineAudioContext(2, 48000 * 5, 48000);
  const oscillator = ctx.createOscillator();
  oscillator.frequency.value = 440;
  const source = ctx.createGain();
  source.gain.value = 0.2;
  oscillator.connect(source);
  const fx = new AudioEngine(ctx, source, {
    scene,
    volume: 90,
    mix: 100,
    ambience: 40,
    adapt: true,
  });
  await fx.ready;
  oscillator.start(0.3);
  oscillator.stop(1.3);
  const states = [];
  for (const t of [0.2, 0.6, 0.8, 1.1, 1.6, 3.8])
    ctx.suspend(t).then(() => {
      fx.tick();
      states.push(fx.meter.playing);
      ctx.resume();
    });
  const result = await ctx.startRendering();
  const data = result.getChannelData(0);
  const rms = (t) =>
    Math.sqrt(data.slice(t * 48000, t * 48000 + 4800).reduce((a, b) => a + b * b, 0) / 4800);
  const tail = scene === 'acoustic' ? rms(1.34) : rms(1.6);
  return {
    states,
    warning: fx.warning,
    before: rms(0.1),
    playing: rms(1),
    tail,
    after: rms(4.8),
    finite: [0, 1].every((channel) => result.getChannelData(channel).every(Number.isFinite)),
  };
}

export async function checkReflections() {
  const rate = 48000;
  const ctx = new OfflineAudioContext(2, rate * 2, rate);
  const src = ctx.createBufferSource();
  src.buffer = ctx.createBuffer(2, rate, rate);
  src.buffer.getChannelData(0)[rate / 2] = 0.6;
  // A single left-side impulse never opens the playback meter. The room must
  // still reflect that first sound into the opposite channel and decay.
  new AudioEngine(ctx, src, { scene: 'acoustic' });
  src.start();
  const right = (await ctx.startRendering()).getChannelData(1);
  const energy = (start, end) =>
    right.slice(rate * start, rate * end).reduce((sum, x) => sum + x * x, 0);
  if (
    energy(0, 0.51) > 1e-10 ||
    energy(0.51, 0.59) < 1e-5 ||
    energy(0.82, 1.05) < 1e-6 ||
    energy(1.7, 2) >= energy(0.82, 1.05) * 0.01
  )
    throw Error('Acoustic reflections or decay incorrect');
}
export async function measureDistortion(drive, level) {
  const ctx = new OfflineAudioContext(2, 48000, 48000);
  const tone = ctx.createOscillator(),
    source = ctx.createGain();
  tone.frequency.value = 440;
  source.gain.value = level;
  tone.connect(source);
  new AudioEngine(ctx, source, { scene: 'radio', drive, volume: 90, mix: 70, ambience: 0 });
  tone.start();
  const buffer = await ctx.startRendering();
  const samples = buffer.getChannelData(0).slice(24000);
  function amplitude(h) {
    let a = 0,
      b = 0;
    samples.forEach((v, i) => {
      const phase = (i * 2 * Math.PI * 440 * h) / 48000;
      a += v * Math.cos(phase);
      b += v * Math.sin(phase);
    });
    return (2 * Math.hypot(a, b)) / samples.length;
  }
  const thd = Math.hypot(...[2, 3, 4, 5, 6, 7, 8].map(amplitude)) / amplitude(1);
  if (!samples.every((v) => Math.abs(v) < 1)) throw Error('Invalid radio output');
  return thd;
}
export async function checkVolume() {
  const ctx = new OfflineAudioContext(2, 48000 * 3, 48000);
  const oscillator = ctx.createOscillator();
  oscillator.frequency.value = 6500;
  const source = ctx.createGain();
  source.gain.value = 0.1;
  oscillator.connect(source);
  const raw = normalize({ scene: 'fire', mix: 100, ambience: 0 });

  const fx = new AudioEngine(ctx, source, raw);
  await fx.ready;
  oscillator.start();
  for (const [time, volume] of [
    [1, 0],
    [2, 90],
  ]) {
    ctx.suspend(time).then(() => {
      raw.volume = volume;
      fx.update(raw);
      ctx.resume();
    });
  }
  const data = (await ctx.startRendering()).getChannelData(0);
  const energy = (second) =>
    data.slice(second * 48000 + 36000, second * 48000 + 45600).reduce((sum, x) => sum + x * x, 0);
  if (!(energy(0) > 1 && energy(1) < energy(0) * 0.01 && energy(2) > energy(0) * 0.95))
    throw Error('Live volume did not mute and restore the signal');
}

export async function checkSwitching() {
  const ctx = new OfflineAudioContext(2, 96000, 48000);
  const original = ctx.createAnalyser.bind(ctx);
  let frame = 0;
  ctx.createAnalyser = () => {
    const analyser = original();
    analyser.getFloatTimeDomainData = (samples) => {
      samples.fill(0.1);
      if (++frame === 3) samples.set([NaN, Infinity, -Infinity]);
    };
    return analyser;
  };
  const raw = normalize();
  const fx = new AudioEngine(ctx, ctx.createGain(), raw);
  fx.tick();
  fx.tick();
  fx.tick();
  if (!fx.meter.playing || !Number.isFinite(fx.meter.level)) throw Error('Meter poisoned');
  for (const scene of [...effects.keys(), 'rain', 'radio']) {
    raw.scene = scene;
    for (const [key, spec] of Object.entries(effects.get(scene).controls)) {
      for (const value of [spec.min, spec.max, spec.initial]) {
        raw.scenes[scene][key] = value;
        raw.adapt = !raw.adapt;
        fx.update(raw);
        await fx.ready;
        fx.tick();
        if (
          fx.applied.scene !== scene ||
          fx.applied.values[key] !== value ||
          fx.applied.adapt !== raw.adapt
        )
          throw Error('Update lost: ' + scene + ' ' + key);
      }
    }
  }
}
