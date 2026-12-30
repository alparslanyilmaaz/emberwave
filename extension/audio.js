import { AudioEngine } from './engine.js';

let session;
function status() {
  if (!session) return {};
  return {tab:session.tab, warning:session.fx.warning, applied:session.fx.applied, lightning:session.fx.lightning, ...session.fx.meter};
}
function stop() {
  if (!session) return;
  const {stream,ctx,timer} = session;
  session = null;
  clearInterval(timer);
  stream.getTracks().forEach(t => t.stop());
  ctx.close();
  chrome.runtime.sendMessage({to:'worker',op:'ended'}).catch(console.warn);
}
async function handle({op,id,settings,tab}) {
  if (op === 'start') {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio:{mandatory:{chromeMediaSource:'tab',chromeMediaSourceId:id}},video:false
    });
    let ctx;
    try {
      ctx = new AudioContext({latencyHint:'interactive'});
      const fx = new AudioEngine(ctx,ctx.createMediaStreamSource(stream),settings);
      session = {tab,stream,ctx,fx,timer:setInterval(() => fx.tick(),80)};
      const track = stream.getAudioTracks()[0];
      track.onended = () => { if (session?.stream === stream) stop(); };
      await ctx.resume();
      if (track.readyState !== 'live' || ctx.state !== 'running') throw Error('Audio unavailable.');
    } catch (e) {
      if (session) stop();
      else {
        stream.getTracks().forEach(t => t.stop());
        ctx?.close();
      }
      throw e;
    }
  }
  if (op === 'settings') session?.fx.update(settings);
  if (op === 'strike') session?.fx.strike();
  if (op === 'stop') stop();
  return status();
}
chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (msg.to !== 'audio') return;
  if (msg.op === 'version') {
    respond({protocol:4});
    return;
  }
  handle(msg).then(respond, e => respond({error:e.message}));
  return true;
});
