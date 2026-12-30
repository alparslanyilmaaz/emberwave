import { effects, normalize, toneControls } from './settings.js';
import { range } from './effects/base.js';

const $ = id => document.getElementById(id);
const defaults = normalize();

export class SceneEditor {
  creating = false;
  editing = false;

  constructor(library, commit, report) {
    this.library = library;
    this.settings = library.settings;
    this.commit = commit;
    for (const [id, effect] of effects) $('base').add(new Option(effect.label, id));
    $('browse').onclick = $('cancel').onclick = () => this.browse();
    $('create').onclick = () => this.openBuilder(false);
    $('edit').onclick = () => this.openBuilder(true);
    $('base').onchange = () => {
      const scene = $('base').value;
      library.preview(scene, { ...defaults.scenes[scene], ...this.tone() });
      this.render();
      this.changed();
    };
    $('name').oninput = () => {
      $('note').textContent = '';
      this.changed();
    };
    $('name').onkeydown = event => {
      if (event.key === 'Enter') $('save').click();
    };
    $('save').onclick = () => {
      try {
        library.save($('name').value, this.editing);
        this.browse();
        $('gallery').scrollTop = 0;
      } catch (error) {
        report(error);
        $('name').focus();
      }
    };
    $('remove').onclick = () => this.confirmRemoval(library.current);
    $('reset').onclick = () => {
      if (this.creating) library.preview(this.settings.scene, {});
      else library.reset();
      this.settings.volume = defaults.volume;
      this.settings[this.switchKey] = defaults[this.switchKey];
      this.render();
      this.changed();
    };
    $('adapt').onchange = event => {
      this.settings[this.switchKey] = event.target.checked;
      this.changed();
    };
    const draft = library.data.draft;
    if (draft) {
      this.creating = true;
      this.editing = Boolean(draft.editing);
      $('name').value = draft.name;
    }
    this.render();
    this.showSelected();
  }

  tone() {
    return Object.fromEntries(Object.keys(toneControls).map(key => [key, this.library.values[key]]));
  }

  showSelected() {
    if (this.creating) return;
    $('gallery').querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
  }

  openBuilder(editing) {
    if (this.creating) return;
    this.creating = true;
    this.editing = editing;
    $('name').value = editing ? this.library.current.name : '';
    $('note').textContent = '';
    this.render();
    $('name').focus();
  }

  browse(id = this.library.current.id) {
    this.creating = this.editing = false;
    this.library.select(id);
    delete this.library.data.draft;
    $('note').textContent = '';
    this.render();
    this.showSelected();
    this.commit();
  }

  get switchKey() {
    return this.settings.scene === 'rain' ? 'continuousRain' : 'adapt';
  }

  updateReset() {
    const { scene, volume } = this.settings;
    const original = this.creating ? defaults.scenes[scene] : this.library.current.values;
    const modified = Object.entries(original).some(([key, value]) => this.library.values[key] !== value);
    $('reset').hidden = !modified && volume === defaults.volume &&
      this.settings[this.switchKey] === defaults[this.switchKey];
  }

  changed() {
    if (this.creating) {
      this.library.data.draft = { scene: this.settings.scene, values: { ...this.library.values },
        name: $('name').value, editing: this.editing };
    } else this.library.remember();
    this.updateReset();
    this.commit();
  }

  confirmRemoval(item) {
    const dialog = $('confirmRemoval');
    $('removeTitle').textContent = 'Remove “' + item.name + '”?';
    dialog.returnValue = '';
    dialog.onclose = () => {
      if (dialog.returnValue !== 'remove') return;
      const active = this.library.current.id === item.id;
      if (!this.library.remove(item.id)) return;
      if (active) this.browse();
      else {
        this.gallery();
        this.commit();
      }
      $('gallery').querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
    };
    dialog.showModal();
  }

  gallery() {
    const tiles = this.library.items.map(item => {
      const button = document.createElement('button');
      button.dataset.scene = item.id;
      button.dataset.art = item.art;
      button.setAttribute('aria-pressed', item.id === this.library.current.id);
      button.title = item.name;
      const title = document.createElement('span');
      title.textContent = item.name;
      button.append(title);
      button.onclick = () => this.browse(item.id);
      if (!item.id.startsWith('user-')) return button;
      const tile = document.createElement('div');
      tile.className = 'customTile';
      const remove = document.createElement('button');
      remove.className = 'removeTile';
      remove.title = 'Remove ' + item.name;
      remove.setAttribute('aria-label', remove.title);
      remove.onclick = () => this.confirmRemoval(item);
      tile.append(button, remove);
      return tile;
    });
    $('gallery').replaceChildren(...tiles);
  }

  render() {
    const { scene } = this.settings;
    const effect = effects.get(scene);
    const custom = this.library.current.id.startsWith('user-');
    $('gallery').hidden = this.creating;
    $('browse').setAttribute('aria-pressed', !this.creating);
    $('create').setAttribute('aria-pressed', this.creating);
    for (const id of ['builder','tone','actions']) $(id).hidden = !this.creating;
    $('edit').hidden = this.creating || !custom;
    $('remove').hidden = !this.editing;
    $('save').textContent = this.editing ? 'Save changes' : 'Save scene';
    $('base').value = scene;
    if (!this.creating) this.gallery();
    $('strike').hidden = !effect.prototype.strike;
    $('switchLabel').textContent = scene === 'rain'
      ? 'Keep rain on during pauses' : 'Soften ambience on loud parts';
    $('adapt').checked = this.settings[this.switchKey];
    const rows = controls => Object.entries(controls).map(([key, spec]) =>
      this.parameter(this.library.values, key, spec));
    $('controls').replaceChildren(...rows(effect.controls));
    $('tone').replaceChildren(...rows(toneControls));
    $('master').replaceChildren(this.parameter(this.settings, 'volume', range('Volume', defaults.volume)));
    this.updateReset();
  }

  parameter(values, key, spec) {
    const row = document.createElement('div');
    row.className = 'parameter';
    const label = document.createElement('label');
    label.htmlFor = key;
    label.textContent = spec.label;
    const input = document.createElement('input');
    const field = document.createElement('input');
    const { min, max, step, unit } = spec;
    Object.assign(input, { type: 'range', id: key, min, max, step, value: values[key] });
    Object.assign(field, { type: 'number', min, max, step });
    field.setAttribute('aria-label', spec.label + ' in ' + unit.trim());
    field.title = 'Enter a value from ' + min + ' to ' + max;
    const update = () => {
      field.value = input.value;
      input.style.setProperty('--pos', 100 * (input.valueAsNumber - min) / (max - min) + '%');
      if (input.valueAsNumber === values[key]) return;
      values[key] = input.valueAsNumber;
      this.changed();
    };
    input.oninput = update;
    input.ondblclick = () => {
      input.value = spec.initial;
      update();
    };
    field.oninput = () => {
      if (!field.value || !field.validity.valid) return;
      input.value = field.value;
      update();
    };
    field.onchange = () => {
      if (Number.isFinite(field.valueAsNumber)) input.value = field.value;
      update();
    };
    field.onkeydown = event => {
      if (event.key === 'Enter') field.blur();
      if (event.key === 'Escape') {
        field.value = input.value;
        field.blur();
      }
    };
    const suffix = document.createElement('span');
    suffix.textContent = unit.trim();
    row.append(label, input, field, suffix);
    update();
    return row;
  }
}
