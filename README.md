# Emberwave

Emberwave is a Chrome extension that adds audio effects to one browser tab at a time. It runs locally and keeps playing when you close the popup.

For a quiet rain sound behind a song, choose **Storm**, turn **Thunder** down to zero and adjust **Storm level**. If you want the rain to continue between tracks, turn on **Keep rain on during pauses**.

![Emberwave showing the six scenes and the controls for Storm](artwork/popup.png)

## Install from source

Use Chrome 116 or later, or a Chromium browser that supports tab capture and offscreen documents. There’s no build step.

1. Clone or download this repository. If you downloaded a ZIP, extract it first.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Turn on **Developer mode**, click **Load unpacked** and select the [extension](extension/) folder that contains `manifest.json`.
4. Play something in a browser tab. Open Emberwave, pick a scene and click **Start on this tab**.

To move the effects to another tab, click **Stop effects** first. If you open the popup on a different tab, the sliders still control the original tab. The play/pause button controls the page you’re looking at.

## Scenes

| Scene | What you’ll hear |
| --- | --- |
| Campfire | A warmer sound with crickets and a wood fire. **Log crackle** controls the pops from the fire. |
| Radio | The music and static pass through the same mono amplifier. Raise **Distortion** to push the signal harder. |
| Storm | Steady rain with occasional thunder. Click **Trigger thunder** to hear an extra strike after a short delay. |
| Vinyl | **Crackle** adds surface noise. **Record wear** softens the highs and makes the pitch drift. |
| Acoustic | **Room** adds short stereo reflections. **Body** brings out the lower midrange. |
| Slowed + Reverb | Playback starts at 85% speed with a lower pitch. Set **Speed** to 100% to keep the reverb at normal speed. |

Drag a slider or type a value beside it. Double-click a slider to restore its default. Emberwave remembers the mix for each scene. **Volume** is shared across scenes.

**Reset** appears when you change a setting. It restores the selected mix, volume and the switch shown below the sliders. Other scenes keep their mixes.

## What gets captured

Emberwave processes everything audible in the selected tab, including speech and ads. It can’t hear a desktop music app or a player on another device. Some protected streams may go silent during capture. Click **Stop effects** to return to normal playback.

Speed control works with accessible audio and video elements on the main page. Embedded players and sites that generate audio directly may still get reverb and warmth without slowing down. Switching scenes or stopping effects restores the player’s previous speed and pitch settings.

## Privacy and permissions

Emberwave processes audio in memory. It doesn’t use the microphone, save recordings or send audio or preferences to a server.

| Permission | Use |
| --- | --- |
| `activeTab` | Access the tab where you open the extension. |
| `tabCapture` | Get that tab’s audio when you start effects. |
| `offscreen` | Keep the audio graph running after the popup closes. |
| `scripting` | Control play, pause, speed and pitch on supported pages. |
| `storage` | Remember your settings locally and track which tab needs its playback speed restored. |

## Development

The [service worker](extension/worker.js) starts and stops capture. The [offscreen document](extension/audio.js) feeds the tab’s audio into the [Web Audio graph](extension/engine.js). The engine creates each effect the first time you select it and reuses it for the rest of the session.

To add a scene, start with [Radio](extension/effects/radio.js) as an example. Extend [Effect](extension/effects/base.js), give the class a unique `id` and a `label`, then register it in [settings.js](extension/settings.js). Build the audio nodes in the constructor and adjust them in `apply(values)`. The popup builds the sliders from the effect’s control definitions.

### Run the tests

From the repository root, run

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Open [the test page](http://127.0.0.1:8765/test.html) in Chromium. It renders synthetic audio with `OfflineAudioContext` and checks scene changes, playback detection, reverb decay and saved settings.

For a live check, reload the extension, start effects on a playing tab and close the popup. Pause for a few seconds, resume, switch scenes and stop effects. Check that the toolbar badge clears and the player returns to its original speed.

## License

Emberwave’s source code is licensed under the [GNU General Public License, version 3 only](LICENSE) (`GPL-3.0-only`). See the [license notice](extension/NOTICE.txt) for the scope of the license.
