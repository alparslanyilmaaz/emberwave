# Emberwave

Emberwave is a Chrome extension that adds audio effects to one browser tab at a time. It runs locally and keeps playing when you close the popup.

![Emberwave showing the six scenes and the controls for Storm](artwork/popup.png)

## Install from source

Use Chrome 116 or later, or a Chromium browser that supports tab capture and offscreen documents. There’s no build step.

1. Clone or download this repository. If you downloaded a ZIP, extract it first.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Turn on **Developer mode**, click **Load unpacked** and select the [extension](extension/) folder that contains `manifest.json`.
4. Play something in a browser tab. Open Emberwave, pick a scene and click **Start on this tab**.

To move the effects to another tab, click **Stop effects** first. If you open the popup on a different tab, the sliders still control the original tab. The play/pause button controls the page you’re looking at.

## Using the controls

Drag a slider or type a value beside it. Double-click a slider to restore its default. Emberwave remembers the mix for each scene. **Volume** is shared across scenes.

**Effect mix** blends the original audio with the processed sound. At 100% you hear the processed version. At 0% you hear the original, though separate sounds such as rain or record crackle can still play. Click **Stop effects** to turn everything off.

**Reset** appears when you change a setting. It restores the selected mix, volume and the switch shown below the sliders. Other scenes keep their mixes.

## Scenes

### Campfire

The music gets a small bass boost, softer highs and two faint echoes. Three recordings play alongside it. The flames, snapping logs and nighttime insects loop at different lengths, so the same snap lands against a different part of the background each time.

**Ambience** controls all three recordings together. **Log crackle** adjusts just the wood snaps. For a quiet fire behind a podcast, set **Effect mix** to 0% to leave the voices alone, then bring up **Ambience** with **Log crackle** low.

### Radio

The radio combines the left and right channels into mono, mixes in static and sends both through the same virtual amplifier. It cuts deep bass and high frequencies to mimic a small speaker. **Distortion** drives the amplifier harder, so loud notes break up first.

For a weak radio signal, leave **Effect mix** at 100% and raise **Static**. If the vocals get too rough, lower **Distortion**. Turning down **Effect mix** brings back some of the original stereo sound and fades the static along with the radio.

### Storm

Rain plays at a steady level while the music gets a little distortion and room echo. The first strike comes after a few seconds of playback. Later strikes come 17 to 42 seconds apart. Each one combines a sharp crack with a lower rumble that trails off across the stereo field.

**Storm level** controls both rain and thunder. Set **Thunder** to 0% for rain alone. To hear a strike on demand, turn both sliders up and click **Trigger thunder** while audio is playing. There’s a short delay before the sound arrives.

Turn on **Keep rain on during pauses** if you want the rain to continue between tracks. Thunder still follows playback.

### Vinyl

A small, slow pitch change repeats every 1.8 seconds, once per turn of a 33⅓ rpm record. A faster wobble rides on top. **Record wear** increases both movements, softens the treble and adds a little distortion. **Crackle** controls the surface hiss, random dust pops and a faint recurring tick.

Try a track with a sustained piano chord. Set **Crackle** to 0% and raise **Record wear** to hear the pitch wander. For a cleaner record with a little surface noise, turn **Record wear** down and bring **Crackle** up just a few percent.

### Acoustic

The scene simulates a small concert room. Sound from each side of the stage reaches both ears at slightly different times. The first reflections arrive 10 to 69 milliseconds after the direct sound, then blend into a short, soft reverb.

**Room** controls how much of that reflected sound you hear. **Body** adjusts the lower midrange around 215 Hz. On a voice-and-guitar recording, start with **Room** at 0% and raise it until you can hear the room between phrases. If the guitar starts to mask the voice, back off **Body**.

### Slowed + Reverb

**Speed** changes the player’s tempo and pitch together. The default is 85%. **Reverb** adds a long stereo tail that starts just after each note. The high frequencies fade first, so the echo gets darker as it dies away. **Warmth** adds bass and softens the highs in the music itself.

To hear what the reverb does, set **Speed** to 100% and **Warmth** to 0%. Raise **Reverb** during a sparse vocal passage, then lower **Speed** to hear the pitch drop.

Speed control works with accessible audio and video elements on the main page. Embedded players and sites that generate audio directly may still get reverb and warmth without slowing down. Switching scenes or stopping effects restores the player’s previous speed and pitch settings.

## What gets captured

Emberwave processes everything audible in the selected tab, including speech and ads. It can’t hear a desktop music app or a player on another device. Some protected streams may go silent during capture. Click **Stop effects** to return to normal playback.

## Privacy and permissions

Emberwave processes audio in memory. It doesn’t use the microphone, save recordings or send audio or preferences to a server.

| Permission | Use |
| --- | --- |
| `activeTab` | Access the tab where you open the extension. |
| `tabCapture` | Get that tab’s audio when you start effects. |
| `offscreen` | Keep the audio graph running after the popup closes. |
| `scripting` | Control play, pause, speed and pitch on supported pages. |
| `storage` | Remember your settings locally and track which tab needs its playback speed restored. |

## Contributing

Start from `develop` and choose it as the base for your pull request. The default branch, `master`, holds stable releases. See the [contribution guide](CONTRIBUTING.md) for branch names, testing and releases.

## Development

The [service worker](extension/worker.js) starts and stops capture. The [offscreen document](extension/audio.js) feeds the tab’s audio into the [Web Audio graph](extension/engine.js). The engine creates each effect the first time you select it and reuses it for the rest of the session.

To add a scene, start with [Radio](extension/effects/radio.js) as an example. Extend [Effect](extension/effects/base.js), give the class a unique `id` and a `label`, then register it in [settings.js](extension/settings.js). Build the audio nodes in the constructor and adjust them in `apply(values)`. The popup builds the sliders from the effect’s control definitions.

### Run the tests

Use Node.js 24 and npm from the repository root. The first two commands install the test runner and headless Chromium. On Linux, the browser installer may ask for permission to install system libraries.

```sh
npm ci
npx playwright install --with-deps --only-shell chromium
npm test
```

To run just the storm checks, use `npm test -- tests/storm.spec.js`. For one test by name, try `npm test -- -g "rain stays continuous"`.

The [GitHub Actions workflow](.github/workflows/tests.yml) runs the suite on pushes and pull requests to `develop` and `master`. The **Chromium tests** job checks scene settings and player controls, then uses `OfflineAudioContext` to measure audio output. The browser tests use the bundled clips and synthetic signals. They don’t start a real tab capture or need a streaming account.

For a live check, reload the extension, start effects on a playing tab and close the popup. Pause for a few seconds, resume, switch scenes and stop effects. Check that the toolbar badge clears and the player returns to its original speed.

## License

Emberwave’s source code is licensed under the [GNU General Public License, version 3 only](LICENSE) (`GPL-3.0-only`). See the [license notice](extension/NOTICE.txt) for the scope of the license.
