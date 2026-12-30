import { Effect, range } from './base.js';

export class VinylEffect extends Effect {
  static id = 'vinyl';
  static label = 'Vinyl';
  static mix = 100;
  static ambienceLabel = 'Crackle';
  static parameters = { wear: range('Record wear', 46) };

  constructor(context, input, output) {
    super(context);
    this.tone = this.filter('lowpass', 10500);
    this.pre = this.gain();
    this.trim = this.gain();
    const pickup = context.createWaveShaper();
    pickup.curve = Float32Array.from({ length: 4097 }, (_, i) =>
      Math.tanh(1.45 * (i / 2048 - 1)) / 1.45);
    pickup.oversample = '2x';

    // Slow pitch drift once per 33 1/3 RPM revolution plus faster flutter.
    const transport = context.createDelay(0.02);
    transport.delayTime.value = 0.002;
    this.wow = this.gain(0);
    this.flutter = this.gain(0);
    for (const [speed, depth] of [[5 / 9, this.wow], [5.8, this.flutter]]) {
      const motor = context.createOscillator();
      motor.frequency.value = speed;
      motor.connect(depth).connect(transport.delayTime);
      motor.start();
    }
    input.connect(this.filter('highpass', 44)).connect(this.filter('lowshelf', 190, 2))
      .connect(transport).connect(this.pre).connect(pickup).connect(this.trim)
      .connect(this.tone).connect(this.wet);

    // Independent surface noise and dust ticks, with a faint repeating groove mark.
    this.texture((t, noise, state) => {
      const scratch = Math.exp(-500 * (t % 1.8));
      return state.mid * 0.045 + noise * (state.pop * 0.36 + scratch * 0.11);
    }, 22).connect(this.filter('highpass', 150)).connect(this.filter('lowpass', 6500))
      .connect(this.ambience).connect(output);
  }

  apply({ wear }) {
    const age = wear / 100;
    const drive = 1 + age * 1.55;
    this.ramp(this.pre.gain, drive);
    this.ramp(this.trim.gain, 1 / Math.pow(drive, 0.82));
    this.ramp(this.tone.frequency, 14500 - age * 10400);
    this.ramp(this.wow.gain, age * 0.00125);
    this.ramp(this.flutter.gain, age * 0.00006);
  }
}
