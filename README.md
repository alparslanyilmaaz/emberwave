# Emberwave

Emberwave processes the audio from one browser tab locally. It targets Chrome 116+ and Chromium browsers with the same Manifest V3 tabCapture and offscreen APIs. Firefox and Safari require different capture implementations.

## Load it

1. Open chrome://extensions or edge://extensions and enable Developer mode.
2. Choose **Load unpacked** and select the **extension** directory beside this README. No build is required.
3. Pin Emberwave. Open the Spotify web player or another audio site, start playback on this browser, and click Emberwave → **Start on this tab**.
4. Switch scenes while listening. The popup can close while effects run. Reopen it and click **Stop effects** to release capture and restore the original sound.

If you open Emberwave on a different tab, the mix controls still affect the original session. Stop that session before attaching the new tab. Play/pause always targets the current page and works with accessible HTML media or the Spotify web player button. Site controls can change. If it fails, use the site's controls.

## Listening

- Summer Fire adds warmth, distant reflections, crickets and wood crackle.
- Vintage Radio defaults to a separate 100% effect mix. Distortion controls the input gain of a saturating mono amplifier. Static passes through the same amp and speaker filters as the music. Try 78% distortion and 15–25% ambience, then raise distortion for heavier breakup.
- Thunderstorm adds rain, room reflections and rolling thunder.
- Effect mix blends processed and direct sound. Ambience controls the separate generated background. Volume adjusts both before a peak compressor. Use Stop for a complete bypass.
- The input meter checks for sustained audio, holds through brief gaps, and fades the background after silence. The optional switch ducks ambience as the source gets louder. Speech and ads also trigger it.

Playback on the Spotify desktop app, another device or another tab is outside this audio path. Protected playback may be silent or unavailable. If that happens, stop effects. Browser-internal pages are unsupported.

## Scenes and Create

Select an illustrated tile to switch sounds. The gallery includes Campfire, Radio, Storm, Vinyl (warm record playback with crackle), Acoustic (a small room with natural reflections) and Slowed + Reverb. Tiles remember their mixes independently, including those that share the same underlying effect.

Open **Create** to start with a copy of the selected sound. Pick Campfire, Radio, Storm, Vinyl, Acoustic or Slowed + Reverb as the base, then adjust the mix, bass, treble and echo. Listen live with effects running. Give it a name and choose **Save scene**. Custom tiles appear first, marked with a star. Click **×** on any custom tile and confirm **Remove** to delete it. Removing the active scene returns to its base sound. Removing another scene leaves your selection alone. You can also use **Edit** to update, rename or remove a scene. **Create** always makes a separate copy. **Cancel** or **Scenes** leaves the editor without saving the draft. Closing the popup mid-edit preserves the draft locally.

Select a scene. Drag a slider for live changes or type a value and press Enter. Values snap to supported steps. Double-click a slider to restore its default. Changes are applied live and remembered separately for each scene. Volume is shared across scenes. Radio, Vinyl, Acoustic, Slowed + Reverb and Campfire share automatic softening. Storm has its own pause switch.

- **Reset** restores the selected tile's original mix (or its last saved custom mix), master volume and the visible switch. Inside Create, it restores the base sound defaults. Other scenes keep their own mixes.
- **Campfire** has log crackle and ambience controls. **Radio** has static and distortion controls.
- **Slowed + Reverb** defaults to 85% speed, 45% reverb and 55% warmth. Speed ranges from 50% to 100% and lowers pitch with tempo. Reverb adds a long stereo tail. Warmth softens highs and lifts bass. Leaving the scene or stopping restores the original speed and pitch settings. Speed works on playing, audible HTML audio and video elements in the main page. Players that hide their audio, use Web Audio directly or run inside an embedded frame may only get reverb and warmth.
- **Acoustic** models an intimate live venue. Body adjusts the lower midrange and Room blends stereo wall reflections with a soft decay. Try Effect mix 82%, Room 48% and Body 55%. Reset recalls those defaults. This processes the entire recording without isolating instruments.
- **Vinyl** adds surface noise with the Crackle slider. Record wear controls saturation, treble loss and pitch drift.
- **Storm** has a Storm level slider for the whole background and a Thunder slider. Set Thunder to zero for rain alone. The first strike is scheduled after 4–9 seconds of playback, then at random intervals of 17–42 seconds. Thunder arrives roughly 0.8–1.4 seconds after each strike. Click **Trigger thunder** for an extra strike. Switching scenes or pausing cancels pending thunder. Effect mix controls the warm speaker distortion and room reflections. The speaker distorts a little more as thunder arrives.

Rain and thunder use separate local stereo clips. If rain cannot load, a backup texture plays. If thunder cannot load, rain continues. The popup reports either condition. Stop and restart effects to retry loading. Storm uses a steady rain level independent of the music’s loudness. Both channels must go silent for 2.4 seconds before rain fades out over 650 ms. Enable **Keep rain on during pauses** to play rain continuously while Storm is active, even before music starts. Thunder still follows playback.

## Add an effect

1. In extension/effects create an ES module exporting a class extending Effect from base.js. Use connectRoom on Effect for shared room acoustics.
2. Define unique static id, name, label and description fields. Declare static parameters using range(label, initial, min, max, unit, step). Use integer steps and a unique key per control. The editor adds mix and ambience automatically.
3. In constructor(context, input, output), call super(context) and connect the processed signal to this.wet. For a separate background, route its source through this.ambience to output. Radio shows how to blend the background into the wet path instead.
4. Implement apply(values) to ramp existing AudioParams. Keep graph construction out of this method. The engine creates an instance on first selection and reuses it until the audio context closes.
5. Import the class and append it to the list in extension/settings.js. Reload the extension. The editor, settings validation and engine all read that registry. Artwork is optional.

## Privacy and tests

Only the user-selected tab is captured. No microphone, recording, uploads, analytics or remote dependencies. Settings, custom scenes and drafts stay in local extension storage. Previously saved presets are left untouched. The scripting permission is used on demand for play/pause.

From the project directory run `python3 -m http.server 8765 --bind 127.0.0.1` and open http://127.0.0.1:8765/test.html in Chromium (ES modules require HTTP here) to render simulated playback and silence with OfflineAudioContext. Each scene checks finite output, signal detection, ambience during a short gap and fade-out. For a live check, play a regular web audio source, start capture, close the popup, pause for four seconds, resume, switch scenes and stop. Check that the badge clears and original playback continues.
