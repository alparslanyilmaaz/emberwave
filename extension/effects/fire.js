import { Effect, range } from './base.js';

export class CampfireEffect extends Effect {
  static id = 'fire';
  static name = 'Summer Fire';
  static label = 'Campfire';
  static description = 'Glowing embers · summer dusk';
  static parameters = { crackle: range('Log crackle', 50) };

  constructor(context, input, output) {
    super(context);
    // Keep the clean path intact. Warm the wet path before the outdoor echoes.
    const speaker = context.createWaveShaper();
    speaker.curve = Float32Array.from({ length: 4097 }, (_, i) =>
      Math.tanh(1.55 * (i / 2048 - 1)) / 1.55);
    speaker.oversample = '2x';
    input.connect(speaker);
    this.connectRoom(speaker, output, [76, 134], 2.5, 9600);

    // Keep isolated wood snaps from overpowering the music at high settings.
    this.fire = context.createWaveShaper();
    this.fire.curve = Float32Array.from({ length: 4097 }, (_, i) =>
      0.62 * Math.tanh((i / 2048 - 1) / 0.62));
    this.fire.oversample = '2x';
    this.fire.connect(this.ambience);
    this.logs = this.gain(0);
    this.logs.connect(this.fire);
    this.ready = this.#load();
  }

  async #loop(name, destination) {
    const url = new URL('../assets/' + name + '.ogg', import.meta.url);
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw Error('Could not load ' + name);
    const buffer = await this.context.decodeAudioData(await response.arrayBuffer());
    if (this.context.state === 'closed') return;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(destination);
    source.start();
  }

  async #load() {
    // Different loop lengths (23, 29 and 35 seconds) keep the layers drifting.
    const warmth = this.gain(2.5);
    const dusk = this.gain(1.15);
    warmth.connect(this.fire);
    dusk.connect(this.fire);
    const [flames, logs, night] = await Promise.allSettled([
      this.#loop('flames', warmth),
      this.#loop('logs', this.logs),
      this.#loop('night', dusk),
    ]);
    if (this.context.state === 'closed') return;
    if (flames.status === 'rejected') {
      this.texture((t, noise, s) => s.low * (0.32 + 0.08 * Math.sin(t))).connect(this.fire);
    }
    if (logs.status === 'rejected') {
      this.texture((t, noise, s) => noise * s.pop * 0.13, 5).connect(this.logs);
    }
    this.warning = [
      (flames.status === 'rejected' || logs.status === 'rejected') && 'Using backup fire audio.',
      night.status === 'rejected' && 'Night ambience unavailable.',
    ].filter(Boolean).join(' ');
  }

  apply({ crackle }) {
    this.ramp(this.logs.gain, crackle / 30);
  }
}
