import { effects, normalize } from './settings.js';

class PlaybackMeter {
  playing = false;
  level = 0;
  #lastSound = -Infinity;
  #sustained = 0;
  #channels;
  #samples;

  constructor(context, input) {
    // A mono analyser can cancel perfectly audible opposite-phase stereo.
    const splitter = context.createChannelSplitter(2);
    input.connect(splitter);
    this.#samples = new Float32Array(4096);
    this.#channels = [0, 1].map(index => {
      const analyser = context.createAnalyser();
      analyser.fftSize = this.#samples.length;
      splitter.connect(analyser, index);
      return analyser;
    });
  }

  sample(time, hold) {
    let energy = 0;
    for (const channel of this.#channels) {
      channel.getFloatTimeDomainData(this.#samples);
      let sum = 0;
      for (const x of this.#samples) {
        if (Number.isFinite(x)) sum += x * x;
      }
      energy = Math.max(energy, sum);
    }
    const rms = Math.sqrt(energy / this.#samples.length);
    const previous = Number.isFinite(this.level) ? this.level : 0;
    this.level = 0.7 * previous + 0.3 * Math.min(1, rms * 5);
    // Hysteresis and a short hold prevent chatter in quiet passages.
    // Require two audible frames to start. Once started, even very quiet
    // passages keep playback alive until both channels reach digital silence.
    this.#sustained = rms > 0.0001 ? this.#sustained + 1 : 0;
    if (this.#sustained >= 2 || (this.playing && energy > 0)) this.#lastSound = time;
    this.playing = time - this.#lastSound < hold;
  }
}

export class AudioEngine {
  #instances = new Map();
  #active;
  #settings;
  #ambienceTarget;

  constructor(context, input, settings) {
    this.context = context;
    this.meter = new PlaybackMeter(context, input);
    // Shape the music upstream of the dry/wet blend. Ambient clips and the
    // playback detector stay independent of user EQ and delay settings.
    this.bass = context.createBiquadFilter();
    this.bass.type = 'lowshelf';
    this.bass.frequency.value = 180;
    this.treble = context.createBiquadFilter();
    this.treble.type = 'highshelf';
    this.treble.frequency.value = 3800;
    this.input = context.createGain();
    input.connect(this.bass).connect(this.treble).connect(this.input);
    this.echo = context.createGain();
    this.echo.gain.value = 0;
    this.treble.connect(this.echo);
    for (const [seconds, position, level] of [[0.18,-0.75,0.32],[0.31,0.75,0.22],[0.49,0,0.12]]) {
      const delay = context.createDelay();
      const pan = context.createStereoPanner();
      const gain = context.createGain();
      delay.delayTime.value = seconds;
      pan.pan.value = position;
      gain.gain.value = level;
      this.echo.connect(delay).connect(pan).connect(gain).connect(this.input);
    }
    this.output = context.createGain();
    this.dry = context.createGain();
    this.output.gain.value = 0;
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -4;
    compressor.knee.value = 4;
    compressor.ratio.value = 12;
    compressor.attack.value = 0.003;
    this.input.connect(this.dry).connect(this.output).connect(compressor).connect(context.destination);
    this.update(settings);
  }

  update(raw) {
    const settings = normalize(raw);
    const { scene, scenes, volume } = settings;
    const values = scenes[scene];
    if (!this.#instances.has(scene)) {
      const Effect = effects.get(scene);
      const instance = new Effect(this.context, this.input, this.output);
      instance.wet.connect(this.output);
      this.#instances.set(scene, instance);
    }
    const next = this.#instances.get(scene);
    if (this.#active && this.#active !== next) {
      this.#ambienceTarget = undefined;
      this.#active.pause?.();
      this.#active.ramp(this.#active.wet.gain, 0);
      this.#active.ramp(this.#active.ambience.gain, 0);
    }
    this.#settings = settings;
    this.#active = next;
    next.apply(values);
    next.ramp(this.bass.gain, values.bass);
    next.ramp(this.treble.gain, values.treble);
    next.ramp(this.echo.gain, values.echo / 100);
    next.ramp(this.output.gain, volume / 100);
    next.ramp(this.dry.gain, 1 - values.mix / 100);
    next.ramp(next.wet.gain, values.mix / 100);
    this.#balance();
  }

  get applied() {
    const { scene, scenes, volume, adapt, continuousRain } = this.#settings;
    return { scene, values: scenes[scene], volume, adapt, continuousRain };
  }

  get ready() {
    return this.#active.ready ?? Promise.resolve();
  }

  strike() {
    if (!this.meter.playing) throw Error('Start playing audio to hear thunder.');
    if (!this.#active.strike?.()) throw Error('Turn up thunder and ambience, or wait for the storm to load.');
  }

  get warning() {
    return this.#active.warning ?? '';
  }

  get lightning() {
    return this.#active.lightning ?? 0;
  }

  tick() {
    this.meter.sample(this.context.currentTime, this.#active.hold ?? 0.55);
    this.#active.tick?.(this.meter.playing);
    this.#balance();
  }

  #balance() {
    const { scene, scenes, adapt, continuousRain } = this.#settings;
    const { playing, level } = this.meter;
    const duck = adapt && Number.isFinite(level) ? 1 / (1 + level * 3) : 1;
    const steady = this.#active.steadyRain;
    const enabled = playing || this.#active.followsSource || (steady && continuousRain);
    // Keep room reflections present on loud notes without washing out the stage.
    const reduction = this.#active.followsSource ? 0.8 + 0.2 * duck : duck;
    const gain = enabled ? scenes[scene].ambience / 100 * (steady ? 1 : reduction) : 0;
    // Let the fade finish. Restarting it every meter tick leaves an audible tail.
    if (gain === this.#ambienceTarget) return;
    this.#ambienceTarget = gain;
    const fade = enabled ? 0.24 : (this.#active.fadeOut ?? 0.095);
    this.#active.ramp(this.#active.ambience.gain, gain, fade);
  }
}
