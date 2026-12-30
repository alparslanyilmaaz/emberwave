import { Effect, range } from './base.js';

async function decode(context, name) {
  const url = new URL('../assets/' + name + '.ogg', import.meta.url);
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw Error('Could not load ' + name + ' audio.');
  return context.decodeAudioData(await response.arrayBuffer());
}

export class StormEffect extends Effect {
  static id = 'rain';
  static name = 'Thunderstorm';
  static label = 'Storm';
  static description = 'Rain on glass · overhead thunder';
  static ambienceLabel = 'Storm level';
  static parameters = { thunder: range('Thunder', 55) };

  // Keep the continuous rain bed through musical rests and high-energy sections.
  hold = 2.4;
  fadeOut = 0.65;
  steadyRain = true;

  #next = null;
  #bolts = new Set();
  #strike;
  #overhead;
  #roll;
  #values;
  lightning = 0;

  constructor(context, input, output) {
    super(context);
    // Soft speaker saturation before the room reflections. Keep the clean
    // path in AudioEngine untouched so Effect mix still controls the blend.
    this.drive = this.gain();
    this.trim = this.gain();
    const speaker = context.createWaveShaper();
    speaker.curve = Float32Array.from({ length: 4097 }, (_, i) =>
      Math.tanh(2.15 * (i / 2048 - 1)) / 2.15);
    speaker.oversample = '2x';
    input.connect(this.drive).connect(speaker).connect(this.trim);
    // Sum rain and thunder before peak control so coincident hits stay bounded.
    // The music still travels through the separate wet and dry paths.
    const ceiling = context.createWaveShaper();
    ceiling.curve = Float32Array.from({ length: 4097 }, (_, i) =>
      0.78 * Math.tanh((i / 2048 - 1) / 0.78));
    ceiling.oversample = '2x';
    ceiling.connect(output);
    this.connectRoom(this.trim, ceiling, [19, 34, 47, 72, 94, 129], 1, 6200);
    this.rain = this.gain(2.2);
    // Soften the outdoor high frequencies as if heard through a window.
    this.rain.connect(this.filter('highshelf', 3800, -3)).connect(this.ambience);
    this.rumble = this.filter('lowpass', 8600);
    this.thunder = this.gain(0);
    // Bypass the rain's adaptive volume reduction for thunder.
    this.rumble.connect(this.filter('highpass', 32))
      .connect(this.filter('lowshelf', 125, 4)).connect(this.thunder).connect(ceiling);
    this.ready = this.#load();
  }

  async #load() {
    // Each asset can play even if the other cannot be fetched or decoded.
    const rain = decode(this.context, 'rain').then(buffer => {
      if (this.context.state === 'closed') return;
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(this.rain);
      source.start();
    }).catch(error => {
      if (this.context.state === 'closed') return;
      console.warn('Using backup rain texture', error);
      this.texture((t, noise, s) => 0.13 * s.mid + 0.12 * s.low + 0.07 * s.pop * noise, 26)
        .connect(this.rain);
      this.backupRain = true;
    });
    const [overhead, strike, roll] = await Promise.allSettled([
      decode(this.context, 'overhead'), decode(this.context, 'strike'),
      decode(this.context, 'thunder'), rain,
    ]);
    this.#overhead = overhead.value;
    this.#strike = strike.value ?? overhead.value ?? roll.value;
    this.#roll = roll.value;
    this.warning = [
      this.backupRain && 'Using backup rain.',
      !this.#strike && 'Thunder unavailable.',
    ].filter(Boolean).join(' ');
  }

  apply(values) {
    this.#values = values;
    this.ramp(this.thunder.gain, values.thunder / 70 * (values.ambience / 100));
    if (!values.thunder || !values.ambience) this.pause();
  }

  tick(playing) {
    if (!playing) {
      this.pause();
      return;
    }
    const now = this.context.currentTime;
    const { thunder, ambience } = this.#values;
    if (!this.#strike || !thunder || !ambience) return;
    this.#next ??= now + 4 + Math.random() * 5;
    if (now >= this.#next) this.strike();
  }

  #play(buffer, time, offset, rate, position, level, cutoff) {
    const bolt = this.context.createBufferSource();
    bolt.buffer = buffer;
    bolt.playbackRate.value = rate;
    const pan = this.context.createStereoPanner();
    pan.pan.value = position;
    const tone = this.filter('lowpass', cutoff);
    const attenuation = this.gain(0);
    attenuation.gain.setValueAtTime(0, time);
    attenuation.gain.linearRampToValueAtTime(level, time + (offset ? 0.18 : 0.005));
    bolt.connect(pan).connect(tone).connect(attenuation).connect(this.rumble);
    bolt.onended = () => {
      bolt.disconnect();
      pan.disconnect();
      tone.disconnect();
      attenuation.disconnect();
      this.#bolts.delete(bolt);
    };
    this.#bolts.add(bolt);
    bolt.start(time, offset);
  }

  strike() {
    const { thunder, ambience } = this.#values;
    if (!this.#strike || !thunder || !ambience) return false;
    const now = this.context.currentTime;
    if (now - (this.lastStrike ?? -Infinity) < 2) return false;
    this.lastStrike = now;
    this.#stopVoices();
    this.lightning = Date.now();
    const distance = 275 + Math.random() * 180;
    const position = Math.random() * 1.2 - 0.6;
    const arrival = now + distance / 343;
    // A close tearing impact, followed by a fracture from a different direction.
    // Vary their order and spacing to keep repeated storms from sounding identical.
    const lead = this.#overhead ?? this.#strike;
    const reverse = Math.random() < 0.35;
    this.#play(reverse ? this.#strike : lead, arrival, 0, 0.87 + Math.random() * 0.16,
      position, 1.12, 10500);
    if (lead !== this.#strike) {
      const gap = Math.random() < 0.6 ? 0.24 + Math.random() * 0.32 : 1.1 + Math.random() * 1.2;
      this.#play(reverse ? lead : this.#strike, arrival + gap, 0,
        0.78 + Math.random() * 0.17, -position, 0.84, 6500);
    }
    // Skip the older clip's impact and let its low tail travel across the room.
    if (this.#roll) {
      this.#play(this.#roll, arrival + 0.35 + Math.random() * 0.9,
        0.55 + Math.random() * 0.5, 0.66 + Math.random() * 0.17, -position, 1.05, 700);
    }
    // Briefly push the speaker on impact. Compensate the extra input gain
    // so the music roughens without jumping in volume.
    const push = 1 + 0.65 * (thunder / 100) * (ambience / 100) ** 0.5;
    for (const [param, peak] of [[this.drive.gain, push], [this.trim.gain, 1 / push]]) {
      const current = param.value;
      param.cancelScheduledValues(now);
      param.setValueAtTime(current, now);
      param.linearRampToValueAtTime(1, arrival);
      param.linearRampToValueAtTime(peak, arrival + 0.08);
      param.linearRampToValueAtTime(1, arrival + 1.65);
    }
    this.#next = now + 17 + Math.random() * 25;
    return true;
  }

  #stopVoices() {
    if (this.#bolts.size) {
      this.ramp(this.drive.gain, 1);
      this.ramp(this.trim.gain, 1);
    }
    for (const bolt of this.#bolts) bolt.stop();
    this.#bolts.clear();
  }

  pause() {
    this.#next = null;
    this.#stopVoices();
  }
}
