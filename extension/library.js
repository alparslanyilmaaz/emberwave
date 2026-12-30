import { effects, normalize, parameters } from './settings.js';

const builtins = [
  ...Array.from(effects, ([scene, type]) => ({ id: scene, name: type.label, scene })),
  { id: 'orbit', name: 'Orbit', scene: 'radio', values: { mix: 14, ambience: 0, drive: 12, bass: 2, treble: 3, echo: 78 } },
].map(item => ({ ...item, art: item.id, values: parameters(item.scene, item.values) }));

// The active audio snapshot travels with its library in one storage write.
// Editing a copy never overwrites a factory scene or another saved mix.
export class SceneLibrary {
  constructor(raw) {
    this.settings = normalize(raw);
    const previous = raw?.library;
    const custom = (Array.isArray(previous?.custom) ? previous.custom : [])
      .filter(item => item && effects.has(item.scene) && typeof item.name === 'string'
        && typeof item.id === 'string' && item.id.startsWith('user-'))
      .map(item => ({ ...item, values: parameters(item.scene, item.values) }));
    const active = previous?.active ?? this.settings.scene;
    this.data = this.settings.library = {
      active: active === 'sun' ? 'acoustic' : active === 'mist' ? 'vinyl' : active,
      custom,
      changes: previous?.changes ?? { ...this.settings.scenes },
    };
    this.select(this.current.id);
    const draft = previous?.draft;
    if (draft && effects.has(draft.scene)) {
      this.data.draft = draft;
      this.preview(draft.scene, draft.values);
    }
  }

  get items() { return [...this.data.custom, ...builtins]; }
  get current() { return this.items.find(item => item.id === this.data.active) ?? builtins[0]; }
  get values() { return this.settings.scenes[this.settings.scene]; }

  select(id) {
    const item = this.items.find(entry => entry.id === id);
    if (!item) return;
    this.data.active = id;
    this.preview(item.scene, this.data.changes[id] ?? item.values);
  }

  preview(scene, values) {
    this.settings.scene = scene;
    this.settings.scenes[scene] = parameters(scene, values);
  }

  remember() {
    this.data.changes[this.current.id] = { ...this.values };
  }

  reset() {
    delete this.data.changes[this.current.id];
    this.select(this.current.id);
  }

  save(name, replace) {
    const id = replace ? this.current.id : 'user-' + crypto.randomUUID();
    if (replace && !this.data.custom.some(item => item.id === id)) throw Error('Choose a custom scene first.');
    const title = name.trim();
    if (!title) throw Error('Give the scene a name.');
    if (this.items.some(item => item.id !== id && item.name.toLowerCase() === title.toLowerCase()))
      throw Error('That name is already in your gallery.');
    const item = { id, name: title, scene: this.settings.scene, art: this.settings.scene,
      values: { ...this.values } };
    this.data.custom = [item, ...this.data.custom.filter(entry => entry.id !== id)];
    delete this.data.changes[id];
    this.select(id);
  }

  remove(id = this.current.id) {
    const target = this.data.custom.find(item => item.id === id);
    if (!target) return false;
    this.data.custom = this.data.custom.filter(item => item.id !== id);
    delete this.data.changes[id];
    if (this.data.active === id) {
      delete this.data.draft;
      this.select(target.scene);
    }
    return true;
  }
}
