import { SceneLibrary } from './library.js';
import { SceneEditor } from './editor.js';

const $ = id => document.getElementById(id);
const send = (op, data = {}) => chrome.runtime.sendMessage({to:'worker', op, ...data});
let settings, tab, active, busy = false;

let revision = 0;
async function persist() {
  const request = ++revision;
  try {
    const response = await send('settings', { settings });
    if (request !== revision) return;
    if (response.error) throw Error(response.error);
    $('note').textContent = '';
    if (!busy) display(response);
  } catch (error) {
    if (request === revision) report(error);
  }
}

function report(error) { $('note').textContent = error.message; }
let lastFlash = Date.now();
$('strike').onclick = async () => {
  $('note').textContent = '';
  try { display(await send('strike')); } catch (error) { report(error); }
};
function display(state) {
  if (state.error) throw Error(state.error);
  active = state.tab;
  $('warning').textContent = state.warning ?? '';
  $('strike').disabled = !state.playing || Boolean(state.warning?.includes('Thunder unavailable'));
  if (state.lightning > lastFlash) {
    lastFlash = state.lightning;
    $('strike').textContent = 'Thunder on the way';
    setTimeout(() => { $('strike').textContent = 'Trigger thunder'; }, 2000);
  }
  $('power').classList.toggle('running', active != null);
  $('status').className = active == null ? '' : 'on';
  $('status').textContent = active == null ? 'Ready' : active !== tab ? 'Another tab' :
    state.playing ? 'Playing' : 'Waiting for audio';
  $('power').textContent = active == null ? 'Start on this tab' : active === tab ? 'Stop effects' : 'Stop on other tab';
  $('power').disabled = false;
}
$('power').onclick = async () => {
  busy = true;
  $('power').disabled = true;
  $('note').textContent = '';
  try {
    display(await send(active == null ? 'start' : 'stop',{tab,settings}));
  } catch (e) {
    report(Error(e.message+' Open a regular audio tab and try again.'));
  } finally {
    busy = false;
    $('power').disabled = false;
  }
};
$('play').onclick = async () => {
  $('note').textContent = '';
  try {
    const [{result}] = await chrome.scripting.executeScript({target:{tabId:tab},func:async () => {
      if (location.hostname === 'open.spotify.com') {
        const button = document.querySelector('[data-testid="control-button-playpause"]');
        if (button && !button.disabled) { button.click(); return true; }
      }
      const media = [...document.querySelectorAll('video,audio')];
      const player = media.find(m=>!m.paused) || media.find(m=>m.currentSrc);
      if (!player) return false;
      if (player.paused) await player.play();
      else player.pause();
      return true;
    }});
    if (!result) throw Error();
  } catch { $('note').textContent = 'Use the player on this page to play or pause.'; }
};
async function init() {
  const version = document.createElement('small');
  version.textContent = 'v' + chrome.runtime.getManifest().version;
  document.querySelector('header b').append(version);
  tab = (await chrome.tabs.query({active:true,currentWindow:true}))[0].id;
  const stored = await chrome.storage.local.get('settings');
  const library = new SceneLibrary(stored.settings);
  settings = library.settings;
  new SceneEditor(library, persist, report);
  async function poll() {
    if (busy) return;
    const state = await send('status');
    if (!busy) display(state);
  }
  await poll();
  setInterval(()=>poll().catch(report),600);
}
init().catch(report);
