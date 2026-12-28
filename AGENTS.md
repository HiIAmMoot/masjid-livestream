# For agents working in this repository

Livestream screens and studio control for masjids: jumuah, Taraweeh, lecture, fundraiser, Eid. Works with vMix and OBS.
The people who use it are volunteers, often during a live broadcast. Reliable and simple goes before clever.
Read `README.md` for what it does and how it is set up.

## Never

- **Never go live by accident.** Try things on the fake studios (`studio/fake-vmix.js`, `studio/fake-obs.js`). In a real studio only with the user's yes, and with `STUDIO_NO_STREAM=1`: it blocks starting the stream.
- **Never commit** keys, passwords, stream keys, studio presets (`.vmix`), sheet addresses, donor data, sound or video. They belong in `keys/`, which stays on the PC. Never print them either, also not in a log or an error.
- **This repository is public. Never name a real masjid, person, city or website in it**: not in code, tests, examples, screenshots or commit messages, and no real amounts. Use made-up ones (`example.org`, `Example Masjid`). What belongs to one masjid goes in its private copy, in `masjid/`.
- **Never change YouTube without a click of the user.** Only the title they saw, over the title they saw.
- **Never skip the check before a push** (`--no-verify`). Switch it on once: `git config core.hooksPath tools/hooks`.
- Don't touch a donation overlay in `masjid/graphics/`: it is shown exactly as the masjid made it. Colours and font may follow the looks from a separate file.

## Where things are

| Folder | What |
|---|---|
| `graphics/` | The screens (`intro`, `no-camera`, `title-bar`, `outro`, `thumbnail`, `fundraiser`, `verses`) and the operator's pages (`index`, `fundraiser-edit`, `looks`, `screens`). Plain HTML, CSS and JS, no build step |
| `graphics/state.js` | Shared by all screens: what is on, texts, looks, and the address parameters for previews |
| `server/` | Port 8765, only on this PC. `server.js` has the list of addresses at the top; `streams.js` decides which livestream is on; `labels.js` holds the texts per language |
| `agent/` | Port 8766: the control page and the automatic steps. `timeline.js` says what happens when |
| `studio/` | `index.js` describes the one interface; `vmix.js` and `obs.js` do the same thing for each program |
| `quran/` | Optional: follows the recitation at Taraweeh. `rules.js` decides what shows (tested without sound), `follow.js` runs Tilawa, `listen.js` is the program. Its own `package.json`, so the rest stays light |
| `listener/` | Optional, Python: hears which phase the jumuah is in. Only reports, never acts |
| `masjid/` | The masjid's own settings, images and pages. Not in this repository; without it `example/` is used |

## How to work here

- `npm install`, then `npm test`: whole livestreams on the fake studios, about 10 seconds. Run it before every commit; add a test for every bug you fix.
- See your change: `node server/server.js 8785`, then `http://localhost:8785/screens.html` shows every screen. Use other ports than 8765 and 8766: a livestream PC has those in use.
- A trial without touching the running system: `GRAPHICS_PORT`, `AGENT_PORT`, `CONTENT_FILE`, `FUNDRAISER_FILE`, `AGENT_STATE`, `AGENT_LOGS`, `MASJID_DIR`, `KEYS_DIR`. A pretend clock: `AGENT_CLOCK=2026-12-25T12:39:30 AGENT_SPEED=10`.
- A new studio action goes into **both** `vmix.js` and `obs.js`, and into both fakes.
- The pages for the operator are written in English; every text on them, also an error from the server, gets its Dutch in `graphics/language.js`. `tests/language.test.js` names what is missing.
- A new text on a screen goes into `labels.js` in every language that is there, plus Arabic.
- As few packages as possible. Ask before adding one.

## Things that are easy to get wrong

- **Screens run in old browsers.** OBS 30 has Chromium 103: no CSS nesting, `:has()`, `color-mix()` or container queries.
- **A studio does not reload a page** when it is shown again. A screen has to take over new texts and looks by itself (`LIVE.onState`), and its `render` runs many times.
- **A screen never goes blank.** When the server is away, it keeps the last good state.
- **The microphone goes on first**, before anything else at the start time: the adhan may not be missed. One missing input never stops the other steps.
- **Texts can be long**: topic 70 letters, Arabic 60, speaker 40. Check your change with those, and with an empty topic.
- **Arabic** is right to left and needs its own font and line height.
- **The verse bar follows, it never corrects.** No mistakes on screen, in a log or on the control page. Wrong for a moment is worse than nothing: a new place shows after a few words in a row.
- **Quran text** is shown word for word as Tanzil has it. Keep a space between two words: without it the letters join.
- **Picture and sound run behind together or not at all.** `delay` in the agent sets both; the verse bar waits just as long.
- **Times** come from the masjid's website or settings, never from the code.
- Windows: paths can hold spaces. Write files as UTF-8.

## Words and looks

- On screen: short labels, no explanations. Colours, fonts and corners come from the variables in `theme.css`, never fixed in a page.
- Quran: only a published translation, word for word, with its source. Never write, shorten or improve a translation yourself.
- Code, comments, documents and commit messages are in simple English. Comments say why, not what.

## Two repositories

A masjid keeps its own part in a private copy of this repository, with this one as `upstream` (see `README.md`).
General improvements are made here first and pulled into the private copy. Never push a private copy here.
