// The one way the system talks to the streaming program. masjid.json says which one: "vmix" or "obs".
//
// createStudio({ type, url, password, inputs, practice, log }) gives:
//   name                      "vMix" or "OBS", for messages
//   practice                  true: actions are only logged, reading still happens
//   status()                  { ok: true, version, streaming, program, overlays, inputs: { <name>: { muted, volume, state } } }
//                             or { ok: false, error }. Never throws.
//                             program = name of the screen that is on; overlays = names of the overlays that are on;
//                             inputs holds every name from `inputs` that exists; volume 0..100 (slider);
//                             state "Running" or "Paused"
//   show(name, { cut })       put a screen on: fade of 1 second, or cut
//   overlay(name, on)         title bar or donation counter over the picture, in or out
//   sound(name, on)           sound of an input on or off
//   play(name)                sound file from the start, sound on
//   resume(name)              keep playing after an unexpected stop
//   pause(name)
//   volume(name, value)       0..100, at once
//   fade(name, value, ms)     slide to a volume; returns at once
//   delay({ picture, sound }) seconds the cameras and the microphone run behind. In vMix the sound of an input cannot be set
//                             from outside: there a second microphone input (micDelayed) has it, and the agent swaps the two
//   stream(on)                start or stop the stream
//   level(name)               loudness of an input now: { level: 0..1 or null, source }. Never throws.
//   close()                   let go of the connection
// An action throws an Error with a short message when it did not work.
// `cameras` = names of the camera inputs; `fps` = frames per second of the vMix preset.
// `inputs` = { intro, picture, title, fundraiser, verses, outro, mic, micDelayed, quran }: the names used in the vMix preset or OBS scene collection.
// STUDIO_NO_STREAM=1: a trial in the real program that can never go live.

const TYPES = { vmix: () => require("./vmix").createVmix, obs: () => require("./obs").createObs };

function createStudio(options) {
  const type = String(options.type || "vmix").toLowerCase();
  if (!Object.hasOwn(TYPES, type)) throw new Error(`Unknown studio "${type}": use "vmix" or "obs"`);
  return TYPES[type]()({ log: console.log, practice: false, ...options });
}

// amplitude 0..1 -> 0..1 on a dB scale: -50 dB = 0, 0 dB = 1
const loudness = (amp) => (amp > 0 ? Math.round(Math.min(1, Math.max(0, (20 * Math.log10(amp) + 50) / 50)) * 1000) / 1000 : 0);

module.exports = { createStudio, loudness };
