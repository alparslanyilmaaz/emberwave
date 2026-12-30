import { syncSpeed } from './playback.js';
import { normalize } from './settings.js';

const engine = (op, data = {}) => chrome.runtime.sendMessage({to:'audio', op, ...data});
const exists = async () => (await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT']})).length > 0;
let idle = Promise.resolve();
let verified = false;

// Persist snapshots in order, independently of live audio. Only the newest
// pending snapshot matters while a previous storage write is in flight.
let pendingSave;
let saving;
async function flush() {
  try {
    while (pendingSave) {
      const settings = pendingSave;
      pendingSave = undefined;
      await chrome.storage.local.set({settings});
    }
  } finally {
    saving = undefined;
  }
}

function save(settings) {
  pendingSave = settings;
  saving ??= flush();
  return saving;
}

async function hasCurrentEngine() {
  if (!await exists()) {
    verified = false;
    return false;
  }
  if (verified) return true;
  const response = await engine('version');
  if (response?.protocol !== 4) {
    await chrome.offscreen.closeDocument();
    await chrome.action.setBadgeText({text:''});
    return false;
  }
  verified = true;
  return true;
}

async function handle(message) {
  const result = await dispatch(message);
  if (!result.error)
    await syncSpeed(result, message);
  return result;
}

async function dispatch({op, tab, settings}) {
  if (op === 'start') {
    settings = normalize(settings);
    if (!chrome.tabCapture?.getMediaStreamId || !chrome.offscreen)
      throw Error('This browser lacks tab audio support. Try Chrome 116 or newer.');
    if (!await hasCurrentEngine()) {
      await chrome.offscreen.createDocument({
        url:'audio.html', reasons:['USER_MEDIA'],
        justification:'Keep the chosen tab audible with local effects after the popup closes.'
      });
    }
    verified = true;
    const current = await engine('status');
    if (current.tab != null) return current;
    const id = await chrome.tabCapture.getMediaStreamId({targetTabId:tab});
    const result = await engine(op,{id,tab,settings});
    if (result.tab != null) await chrome.action.setBadgeText({text:'ON'});
    return result;
  }
  if (op === 'ended') {
    const state = await exists() ? await engine('status') : {};
    if (state.tab == null) await chrome.action.setBadgeText({text:''});
    return state;
  }
  if (op === 'settings') {
    // Both ends compare the same canonical values, independent of gallery
    // metadata, missing defaults and fields from previous versions.
    const snapshot = normalize(settings);
    if (!chrome.offscreen || (!verified && !await hasCurrentEngine())) return {};
    const result = await engine(op, {settings: snapshot});
    if (result.error || result.tab == null) return result;
    const { scene, scenes, adapt, volume, continuousRain } = snapshot;
    const actual = result.applied;
    if (actual?.scene !== scene || actual.adapt !== adapt || actual.volume !== volume ||
        actual.continuousRain !== continuousRain ||
        Object.entries(scenes[scene]).some(([key, value]) => actual.values[key] !== value)) {
      throw Error('Could not apply the selected scene. Reload Emberwave to update the audio engine.');
    }
    return result;
  }
  if (!chrome.offscreen || !await hasCurrentEngine()) return {};
  const result = await engine(op,{settings});
  if (op === 'stop') await chrome.action.setBadgeText({text:''});
  return result;
}

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (msg.to !== 'worker') return;
  const task = idle.then(() => handle(msg));
  // Keep capture start, settings and stop ordered. Disk I/O never blocks the next ramp.
  idle = task.catch(() => {});
  task.then(async result => {
    if (msg.op === 'settings' && !result.error) await save(msg.settings);
    respond(result);
  }).catch(error => respond({error:error.message}));
  return true;
});
chrome.tabs.onRemoved.addListener(tab => {
  idle = idle.then(async () => {
    if (await exists() && (await engine('status')).tab === tab) await handle({op:'stop'});
  }).catch(console.warn);
});
chrome.tabs.onUpdated.addListener((tab, change) => {
  if (change.status !== 'complete') return;
  idle = idle.then(async () => {
    const { speedTab } = await chrome.storage.session.get('speedTab');
    if (tab === speedTab) await handle({op:'status', reload:true});
  }).catch(console.warn);
});
