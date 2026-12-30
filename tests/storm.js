import { AudioEngine } from '../extension/engine.js';
import { effects } from '../extension/settings.js';

export async function checkRainContinuity() {
  const hz = 24000;
  const ctx = new OfflineAudioContext(2, hz * 50, hz);
  // Feed just the detector so we can measure rain without music masking dropouts.
  const detector = ctx.createChannelSplitter(2);
  ctx.createChannelSplitter = () => detector;
  const stereo = ctx.createChannelMerger(2);
  const tone = ctx.createOscillator();
  const level = ctx.createGain();
  const invert = ctx.createGain();
  invert.gain.value = -1;
  tone.connect(level).connect(stereo, 0, 0);
  level.connect(invert).connect(stereo, 0, 1);
  stereo.connect(detector);
  for (const [t, value] of [
    [0, 0.12],
    [8, 0],
    [9.8, 0.6],
    [12, 0.000001],
    [18, 0.4],
    [21, 0],
    [23, 0.2],
    [32, 0.000001],
    [38, 0.5],
    [46, 0],
  ]) {
    level.gain.setValueAtTime(value, t);
  }
  tone.start();
  const fx = new AudioEngine(ctx, ctx.createGain(), { scene: 'rain', thunder: 0, adapt: true });
  await fx.ready;
  if (fx.warning) throw Error(fx.warning);
  for (let t = 0.08; t < 50; t += 0.08) {
    ctx.suspend(t).then(() => {
      fx.tick();
      ctx.resume();
    });
  }
  const data = (await ctx.startRendering()).getChannelData(0);
  for (let i = hz; i < hz * 46; i += hz / 20) {
    const chunk = data.subarray(i, i + hz / 20);
    const rms = Math.sqrt(chunk.reduce((sum, v) => sum + v * v, 0) / chunk.length);
    if (!(rms > 0.002)) throw Error('Rain dropout at ' + i / hz);
  }
  if (!data.subarray(49.5 * hz).every((x) => Math.abs(x) < 0.00001))
    throw Error('Rain did not fade');
}
export async function checkAutomaticThunder() {
  const rate = 24000;
  const ctx = new OfflineAudioContext(2, rate * 55, rate);
  const Storm = effects.get('rain');
  const fx = new Storm(ctx, ctx.createGain(), ctx.destination);
  await fx.ready;
  fx.ambience.gain.value = 0.24;
  fx.apply({ ambience: 24, thunder: 55 });
  const strikes = [];
  const strike = fx.strike.bind(fx);
  fx.strike = () => {
    if (strike()) strikes.push(ctx.currentTime);
  };
  for (let t = 0.1; t < 54; t += 0.5) {
    ctx.suspend(t).then(() => {
      fx.tick(true);
      ctx.resume();
    });
  }
  const buffer = await ctx.startRendering();
  if (
    strikes.length < 2 ||
    strikes[0] < 4 ||
    strikes[0] > 10 ||
    strikes.slice(1).some((time, i) => time - strikes[i] < 17 || time - strikes[i] > 42.6)
  )
    throw Error('Unexpected thunder timing: ' + strikes);
  for (let channel = 0; channel < 2; channel++) {
    if (!buffer.getChannelData(channel).every((x) => Number.isFinite(x) && Math.abs(x) < 1))
      throw Error('Storm mix clipped at default levels');
  }
}
export async function renderStrike(cancel = false) {
  const ctx = new OfflineAudioContext(2, 48000 * 4, 48000);
  const input = ctx.createGain();
  const Storm = effects.get('rain');
  const fx = new Storm(ctx, input, ctx.destination);
  await fx.ready;
  if (fx.warning) throw Error(fx.warning);
  fx.rain.disconnect(); // isolate thunder from the continuous rain bed
  fx.ambience.gain.value = 1;
  fx.apply({ ambience: 100, thunder: 100 });
  fx.strike();
  if (!fx.lightning) throw Error('Missing lightning event');
  if (cancel) fx.pause();
  const data = (await ctx.startRendering()).getChannelData(0);
  return {
    silent: data.every((x) => Math.abs(x) < 0.00001),
    early: data.subarray(0, 36000).some((x) => Math.abs(x) >= 0.00001),
    audible: data.subarray(42000).some((x) => Math.abs(x) > 0.01),
  };
}
