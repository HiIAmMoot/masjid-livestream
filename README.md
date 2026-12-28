# Masjid livestream

One package for every livestream of a masjid, with **vMix or OBS**.

| Livestream | Screens | Runs by itself |
|---|---|---|
| Jumuah | intro with countdown, title bar, no camera, outro, thumbnail | yes, if you switch it on |
| Taraweeh | the same, with the night | yes, if you switch it on |
| Lecture | the same | buttons |
| Fundraiser | the same, plus a donation counter over the picture | buttons |
| Eid prayer | the same | buttons |

Every screen is in your own language and Arabic, in your own colours, fonts, logo and pattern.
Around the jumuah on Friday the screens always show the jumuah, also when something else was prepared for that evening.

## Start

1. Install [Node.js](https://nodejs.org) 22 or newer on the stream PC (Windows).
2. In this folder: `npm install`
3. `npm start`
4. Open http://localhost:8765/ for the dashboard and http://127.0.0.1:8766/ for the control page.

Without a `masjid` folder you see the example masjid. Go to **Looks**, change what you want and press Save: that makes your own `masjid` folder.

Start with Windows: `powershell -ExecutionPolicy Bypass -File agent\install-autostart.ps1`

## Pages

The pages are in Dutch or English: by default the language of your browser, or pick one at the top right.

- **Livestream**: which one, topic, speaker, date and time, previews, YouTube title. For a lecture or fundraiser also the flyer, which then fills the intro.
- **Fundraiser**: goal, amount raised, milestones, actions, donate link and IBAN.
- **Looks**: colours, fonts, corners, pattern, logo, photo, texts and links. Shown at once, on the screens after Save.
- **Screens**: every screen of every livestream on one page, with sample texts.
- **Control**: the buttons during the livestream: intro, picture, title bar, donations, outro, mic, stream, panic. The outro stops the stream after a minute.

## The studio

Use these names, or put your own in `masjid.json` under `studio.inputs`. Browser sources are 1920 × 1080.

| Name | What | Address |
|---|---|---|
| INTRO | browser | http://localhost:8765/intro.html |
| NO-CAMERA | browser, or your camera | http://localhost:8765/no-camera.html |
| TITLE-BAR | browser, transparent | http://localhost:8765/title-bar.html |
| FUNDRAISER | browser, transparent | http://localhost:8765/fundraiser.html |
| OUTRO | browser | http://localhost:8765/outro.html |
| MIC | microphone or mixing desk | |
| QURAN | sound file before the jumuah | |

**vMix**: switch on Settings > Web Controller (port 8088). Title bar and donations use overlay channels 1 and 2. One takes the other away: both are at the bottom.

**OBS** (28 or newer): Tools > WebSocket Server Settings, enable it and put the password in `keys/.env`.
INTRO, NO-CAMERA and OUTRO are scenes. TITLE-BAR and FUNDRAISER are browser sources in the scenes that should show them, with "Shutdown source when not visible" on.
Set the microphone under Settings > Audio, and switch "Restart playback when source becomes active" off for QURAN.

A trial that can never go live: start with `STUDIO_NO_STREAM=1`.

## masjid.json

The Looks page keeps the looks, texts and links. The rest you set once by hand:

```json
{
  "language": "nl",
  "currency": "EUR",
  "studio": { "type": "obs", "inputs": { "picture": "Camera" } },
  "jumuah": { "source": "fixed", "time": "13:15" },
  "timing": { "introMinutes": 5, "pictureSeconds": 10, "endSeconds": 60, "outroMinutes": 90 },
  "speakers": [["Name", "الاسم"]],
  "fundraiser": { "source": "manual" }
}
```

The jumuah time can also come from your website:

- `{ "source": "page", "url": "https://…", "after": "text just before the time", "until": "text after it" }`
- `{ "source": "json", "url": "https://…", "field": "today.jumuah" }`

Taraweeh counts down to the adhan of Isha. You type that time in, or it comes from your website, per day:

- `"taraweeh": { "source": "table", "url": "https://…", "column": "Isha" }`: a page with a table, one row per day; `column` is the heading of the Isha column
- `"taraweeh": { "source": "json", "url": "https://…", "field": "days.{date}.isha" }`: `{date}` becomes `2027-02-10`

`language` has standard texts for `en` and `nl`. For another language, fill in the texts on the Looks page once.

## Going further than the Looks page

- `masjid/theme.css`: extra CSS for all screens, loaded last.
- `masjid/graphics/intro.html` (or another screen): your own page instead of the standard one. Copy the standard one from `graphics/` to start.

- An own donation overlay: put its folder in `masjid/graphics/` and its page in `masjid.json`: `"fundraiser": { "overlay": "my-overlay/index.html" }`. It is shown exactly as it is. It can follow the looks by itself with `/masjid.js`.

Updating this package never touches your `masjid` folder.

## Donations from a Google Sheet

1. In the sheet: Share > Anyone with the link can view. So only put totals in it, never names of donors.
2. Its link in `keys/.env`: `FUNDRAISER_SHEET=`
3. In `masjid.json`: `"fundraiser": { "source": "sheet", "tab": "OUTPUT" }` (without `tab`: the first tab)

The first row holds the column names: `key`, `value` (with `title`, `goal`, `raised`, `iban`, `donate_url` below) and optionally `milestone_label`, `milestone_target`, `action_title`, `action_count`, `action_target`.
The sheet is read through the free [opensheet](https://github.com/benborgers/opensheet), so a change can take 30 seconds.
A reader of your own: `FUNDRAISER_READER=` in `keys/.env`, or `"reader"` next to `"tab"`. `keys/.env` goes first.

## Your own private copy

Your looks, texts and settings are in `masjid/`. To keep them safe on GitHub as well, make a **private** copy that follows this package.
Not with the Fork button: GitHub makes a fork of a public repository public too.

1. Make an empty private repository on GitHub.
2. On the stream PC:

```
git clone https://github.com/HiIAmMoot/masjid-livestream.git my-livestream
cd my-livestream
git remote rename origin upstream
git remote set-url --push upstream no-push
git remote add origin <address of your private repository>
git config core.hooksPath tools/hooks
```

3. Take the line `/masjid/` out of `.gitignore`, commit, and `git push -u origin main`.

Getting an update of this package: `git pull --no-rebase upstream main`, then `npm install`.

Keys, passwords and studio presets are in no repository: `keys/` stays on the PC. A check looks for them before every push.
Names that may not be in the public package go in `keys/private-names.txt`.

## Working on the code

[AGENTS.md](AGENTS.md) has the rules and the pitfalls, for people and for AI agents.

## Tests

`npm test` runs whole livestreams on a fake vMix and a fake OBS. Nothing real is touched.

## Listener (optional)

`listener/` hears in which phase the jumuah is (adhan, khutbah, prayer) and only reports it on the control page. It needs Python, an NVIDIA graphics card and `listener.mic` in `masjid.json`.

## Licence

Free for masjids and other charities, and for any other noncommercial use: use it, change it, share it. Selling it is not allowed.
The rules are in [LICENSE.md](LICENSE.md) (PolyForm Noncommercial 1.0.0).

A masjid may pay somebody to install, adapt or run it for that masjid, as long as the software itself stays free.

The fonts have a licence of their own: [OFL.txt](graphics/assets/fonts/OFL.txt).
The donation counter loads [p5.js](https://p5js.org) (LGPL 2.1) and [qr-code-styling](https://github.com/kozakdenys/qr-code-styling) (MIT) from the internet.
