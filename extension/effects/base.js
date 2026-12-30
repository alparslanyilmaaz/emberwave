export function range(label, initial, min = 0, max = 100, unit = '%', step = 1) {
  return { label, initial, min, max, unit, step };
}

// Each instance owns one wet path and one gated ambience bus for a session.
// The engine owns the shared dry path, master gain and source meter.
export class Effect {
  static mix = 70;
  static parameters = {};

  static get controls() {
    return {
      mix: range('Effect mix', this.mix),
      ambience: this.ambienceControl ?? range(this.ambienceLabel ?? 'Ambience', 24),
      ...this.parameters,
    };
  }

  constructor(context) {
    this.context = context;
    this.wet = this.gain(0);
    this.ambience = this.gain(0);
  }

  gain(value = 1) {
    const node = this.context.createGain();
    node.gain.value = value;
    return node;
  }

  filter(type, frequency, gain = 0) {
    const node = this.context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.gain.value = gain;
    node.Q.value = 0.7;
    return node;
  }

  ramp(param, target, seconds = 0.045) {
    const now = this.context.currentTime;
    if (!Number.isFinite(target) || !Number.isFinite(now) || this.context.state === 'closed') return;
    const value = Math.fround(Math.min(param.maxValue, Math.max(param.minValue, target)));
    if (!Number.isFinite(value)) return;
    const duration = Number.isFinite(seconds) && seconds > 0 ? seconds : 0.045;
    // Replace any unfinished transition at its current value during a drag.
    // A linear ramp reaches its exact endpoint, including zero for mute.
    // Anchor the new ramp at this frame even if the last ramp finished long ago.
    // Otherwise the browser can interpolate from an earlier automation event.
    const current = param.value;
    param.cancelScheduledValues(now);
    param.setValueAtTime(Number.isFinite(current) ? current : value, now);
    param.linearRampToValueAtTime(value, now + duration);
  }

  // Render once per session. A generator gets fresh noise state for each channel.
  texture(sample, eventsPerSecond = 0) {
    const rate = this.context.sampleRate;
    const buffer = this.context.createBuffer(2, 13 * rate, rate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      const state = { channel, low: 0, mid: 0, pop: 0 };
      let decay = 0;
      for (let i = 0; i < data.length; i++) {
        const noise = Math.random() * 2 - 1;
        state.low += 0.027 * (noise - state.low);
        state.mid += 0.32 * (noise - state.mid);
        if (eventsPerSecond && Math.random() < eventsPerSecond / rate) {
          state.pop = Math.random() ** 3;
          decay = Math.exp(-1 / (rate * (0.002 + Math.random() * 0.018)));
        }
        state.pop *= decay;
        const fade = Math.min(1, i / 500, (data.length - 1 - i) / 500);
        data[i] = sample(i / rate, noise, state) * fade;
      }
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.start();
    return source;
  }

  connectRoom(input, output, delays, warmth, cutoff) {
    this.ambience.connect(output);
    this.bass = this.filter('lowshelf', 240, warmth);
    this.tone = this.filter('lowpass', cutoff);
    input.connect(this.bass).connect(this.tone).connect(this.wet);
    for (const ms of delays) {
      const delay = this.context.createDelay();
      delay.delayTime.value = ms / 1000;
      const pan = this.context.createStereoPanner();
      pan.pan.value = Math.sin(ms) * 0.85;
      this.tone.connect(delay).connect(pan).connect(this.gain(5 / (50 + ms))).connect(this.wet);
    }
  }
}
