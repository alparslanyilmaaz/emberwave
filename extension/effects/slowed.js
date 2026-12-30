import { Effect, range } from './base.js';

// A diffuse stereo tail with a short gap to keep attacks clear. Higher
// frequencies decay sooner, leaving a soft, darker wash between notes.
function hall(context) {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(2, Math.ceil(3.6 * rate), rate);
  let seed = 1087;
  for (let channel = 0; channel < 2; channel++) {
    const samples = buffer.getChannelData(channel);
    let low = 0;
    for (let i = Math.round(0.042 * rate); i < samples.length; i++) {
      const t = i / rate - 0.042;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      low += 0.32 * (noise - low);
      samples[i] = Math.min(1, t / 0.065) *
        (low * Math.exp(-2.05 * t) + (noise - low) * Math.exp(-4.3 * t));
    }
  }
  return buffer;
}

export class SlowedEffect extends Effect {
  static id = 'slowed';
  static label = 'Slowed + Reverb';
  static controls = {
    speed: range('Speed', 85, 50, 100),
    ambience: range('Reverb', 45),
    mix: range('Warmth', 55),
  };
  followsSource = true;

  constructor(context, input, output) {
    super(context);
    input.connect(this.filter('lowshelf', 185, 1.6))
      .connect(this.filter('highshelf', 3600, -4)).connect(this.wet);

    const reverb = context.createConvolver();
    reverb.buffer = hall(context);
    input.connect(this.filter('highpass', 170)).connect(this.filter('lowpass', 7200))
      .connect(reverb).connect(this.gain(1.6)).connect(this.ambience).connect(output);
  }

  // The engine blends warmth and reverb. The worker controls source speed.
  apply() {}
}
