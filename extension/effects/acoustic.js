import { Effect, range } from './base.js';

// A small timber room. Early reflections locate the walls, while a short
// diffuse stereo tail and broad midrange lift bring out string attacks.
export class AcousticEffect extends Effect {
  static id = 'acoustic';
  static label = 'Acoustic';
  static mix = 82;
  static ambienceLabel = 'Room';
  static parameters = { body: range('Body', 55) };

  constructor(context, input, output) {
    super(context);
    this.body = this.filter('peaking', 225);
    const presence = this.filter('peaking', 2600, 2.2);
    input.connect(this.filter('highpass', 58)).connect(this.body).connect(presence);
    presence.connect(this.filter('highshelf', 7900, -1.5)).connect(this.wet);

    const room = context.createConvolver();
    const rate = context.sampleRate;
    const impulse = context.createBuffer(2, Math.ceil(rate * 0.9), rate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = impulse.getChannelData(channel);
      for (let frame = Math.floor(rate * 0.026); frame < samples.length; frame++) {
        const t = frame / rate;
        samples[frame] = (Math.random() * 2 - 1) * Math.exp(-7.8 * (t - 0.026));
      }
      for (const ms of [13, 23, 36, 52]) {
        samples[Math.round(rate * (ms + channel * 3) / 1000)] += 210 / ms;
      }
    }
    room.buffer = impulse;
    presence.connect(room).connect(this.filter('lowpass', 6300))
      .connect(this.gain(1.7)).connect(this.ambience).connect(output);
  }

  apply({ body }) {
    this.ramp(this.body.gain, (body - 35) / 12);
  }
}
