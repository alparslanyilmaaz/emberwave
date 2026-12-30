// Runs in the captured page's isolated world. A live tab stream cannot
// continuously play slower than real time without accumulating a backlog.
export function setPageSpeed(rate) {
  const key = '__emberwaveSpeed';
  if (globalThis[key]) return globalThis[key](rate);
  if (rate == null) return false;

  const original = new Map();
  function apply(media) {
    if (!(media instanceof HTMLMediaElement) || media.paused || media.muted ||
        !media.volume || media.srcObject) return false;
    if (!original.has(media)) {
      original.set(media, { playbackRate: media.playbackRate, preservesPitch: media.preservesPitch });
    }
    try {
      if (media.preservesPitch) media.preservesPitch = false;
      if (media.playbackRate !== rate) media.playbackRate = rate;
      return Math.abs(media.playbackRate - rate) < 0.001;
    } catch {
      restore(media);
      return false;
    }
  }

  function restore(media) {
    const saved = original.get(media);
    if (!saved) return;
    original.delete(media);
    try { Object.assign(media, saved); } catch { /* Player no longer writable. */ }
  }

  const onPlay = event => apply(event.target);
  const onEnd = event => restore(event.target);
  function update(next) {
    if (next == null) {
      clearInterval(timer);
      document.removeEventListener('play', onPlay, true);
      document.removeEventListener('volumechange', onPlay, true);
      document.removeEventListener('ended', onEnd, true);
      window.removeEventListener('pagehide', stop);
      for (const media of original.keys()) restore(media);
      delete globalThis[key];
      return false;
    }
    rate = next;
    for (const media of original.keys()) {
      if (!media.isConnected || media.paused || media.muted || !media.volume) restore(media);
    }
    let supported = false;
    for (const media of document.querySelectorAll('audio,video')) {
      if (apply(media)) supported = true;
    }
    return supported;
  }

  const stop = () => update(null);
  document.addEventListener('play', onPlay, true);
  document.addEventListener('volumechange', onPlay, true);
  document.addEventListener('ended', onEnd, true);
  window.addEventListener('pagehide', stop);
  // Release the player even when an extension reload invalidates this script.
  const timer = setInterval(() => {
    if (!chrome.runtime?.id) stop();
    else for (const media of original.keys()) {
      if (!media.isConnected) restore(media);
    }
  }, 3000);
  globalThis[key] = update;
  return update(rate);
}

// The offscreen capture can outlive a service worker. Remember which tab
// needs restoration even if the next worker event is Stop.
let sourceTab;
let lastRate;
let supported;
async function execute(tabId, rate) {
  try {
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId }, func: setPageSpeed, args: [rate],
    });
    return frame?.result === true;
  } catch {
    return false;
  }
}

export async function syncSpeed(state, { op, reload }) {
  if (sourceTab === undefined) sourceTab = (await chrome.storage.session.get('speedTab')).speedTab ?? null;
  const tab = state.applied?.scene === 'slowed' ? state.tab : null;
  if (sourceTab !== tab) {
    if (sourceTab != null) await execute(sourceTab, null);
    sourceTab = tab;
    lastRate = undefined;
    await chrome.storage.session.set({ speedTab: tab });
  }
  if (tab == null) return;
  const rate = state.applied.values.speed / 100;
  if (reload || rate !== lastRate || (op === 'status' && !supported)) {
    supported = await execute(tab, rate);
    lastRate = rate;
  }
  if (!supported && state.playing) state.warning = 'Reverb is on. This player may not support speed changes.';
}
