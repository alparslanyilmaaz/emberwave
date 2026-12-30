import { Effect, range } from './base.js';

export class RadioEffect extends Effect {
  static id = 'radio';
  static name = 'Vintage Radio';
  static label = 'Radio';
  static description = 'Overdriven amp · AM static';
  static mix = 100;
  static ambienceLabel = 'Static';
  static parameters = {
    drive: range('Distortion', 78),
  };

  constructor(context, input) {
    super(context);
    const mono = this.gain();
    mono.channelCountMode = 'explicit';
    mono.channelCount = 1;
    input.connect(mono);
    // Music and interference saturate together in the receiver.
    this.texture((t, noise, s) => 0.045 * (noise - s.mid) + s.pop * noise * 0.16, 32)
      .connect(this.ambience).connect(this.gain(0.42)).connect(mono);

    const amp = context.createWaveShaper();
    amp.curve = Float32Array.from({ length: 8193 }, (_, i) =>
      Math.tanh(2.4 * (i / 4096 - 1) + 0.23) - Math.tanh(0.23));
    amp.oversample = '4x';
    this.pre = this.gain();
    this.trim = this.gain(0.25);
    this.highpass = this.filter('highpass', 270);
    this.presence = this.filter('peaking', 1350, 3);
    this.speaker = this.filter('peaking', 850, 2);
    this.lowpass = this.filter('lowpass', 3250);
    this.rolloff = this.filter('lowpass', 3950);
    mono.connect(this.highpass).connect(this.filter('lowpass', 4200))
      .connect(this.presence).connect(this.pre).connect(amp)
      .connect(this.filter('highpass', 230)).connect(this.speaker)
      .connect(this.lowpass).connect(this.rolloff).connect(this.trim).connect(this.wet);
  }

  apply({ drive }) {
    const boost = 1 + 6 * (drive / 100) ** 2;
    this.ramp(this.pre.gain, boost);
    this.ramp(this.trim.gain, 0.39 / Math.sqrt(boost));
  }
}
