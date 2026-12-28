// Listens to the microphone during Taraweeh and tells the graphics server which word is recited.
// Asleep the rest of the time. Changes nothing in the studio.
// Run:   node quran/listen.js                          the microphone in masjid.json (listener.mic)
//        node quran/listen.js --file night.wav [--from 600]   a recording at real speed, for a trial
const { spawn } = require("child_process");
const os = require("os");
const path = require("path");
const { createFollower, RATE } = require("./follow");
const masjid = require("../server/masjid");

const arg = (name) => { const i = process.argv.indexOf("--" + name); return i > 0 ? process.argv[i + 1] : null; };
const FILE = arg("file"), FROM = arg("from") || "0";
const SERVER = (process.env.GRAPHICS_URL || `http://127.0.0.1:${process.env.GRAPHICS_PORT || 8765}`).replace(/\/$/, "");
const MIN = 60e3, BLOCK = RATE / 10 * 2;      // 0.1 s, 16 bits
const BEFORE = 60 * MIN, AFTER = 5 * 60 * MIN;
const MAX_BEHIND = 5;                         // seconds; a PC that was busy skips ahead, it never lags behind for the rest of the night
const CAPTURE = 0.1;                          // seconds a sound waits in the sound card
const log = (m) => console.error(m);

try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* the stream goes first; not needed */ }

let trouble = "", queue = Promise.resolve();
// In order, and a server that is away for a moment is no reason to stop
function tell(m) {
  queue = queue.then(async () => {
    try {
      const r = await fetch(SERVER + "/api/verse", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(m), signal: AbortSignal.timeout(2e3) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.status);
      trouble = "";
    } catch (e) { if (trouble !== e.message) log("graphics server: " + (trouble = e.message)); }
  });
}

async function wanted() {
  if (FILE) return true;
  try {
    const s = await (await fetch(SERVER + "/api/state", { signal: AbortSignal.timeout(5e3) })).json();
    if (s.kind !== "taraweeh" || !s.date || !s.time) return false;
    const past = Date.now() - new Date(`${s.date}T${s.time}:00`);
    return past > -BEFORE && past < AFTER;
  } catch { return null; }                    // unknown: carry on with what it was doing
}

let session = null;
async function start() {
  const mic = masjid.config().listener.mic;
  if (!FILE && !mic) throw new Error("listener.mic is missing in masjid.json");
  const s = { stopped: false, waiting: [], arrived: 0 };
  session = s;
  const at = (t) => s.arrived - (s.waiting.length / 10 + s.follower.now - t + (FILE ? 0 : CAPTURE)) * 1e3; // from sound time to clock time
  s.follower = await createFollower({
    show: (p) => tell({ surah: p.surah, ayah: p.ayah, word: p.word, words: p.words, at: at(p.at) }),
    hide: (t) => tell({ hide: true, at: at(t) }),
  });
  if (s.stopped) return s.follower.close();
  const source = FILE ? ["-re", "-ss", FROM, "-i", path.resolve(FILE)] : ["-f", "dshow", "-audio_buffer_size", "100", "-i", "audio=" + mic];
  s.ffmpeg = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", ...source, "-ac", "1", "-ar", String(RATE), "-f", "s16le", "-"], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  s.ffmpeg.stderr.on("data", (d) => log("ffmpeg: " + String(d).trim().slice(0, 300)));
  s.ffmpeg.on("error", (e) => { log("ffmpeg: " + e.message); stop(s); });
  s.ffmpeg.on("close", () => { if (FILE) setTimeout(() => process.exit(0), 3e3); stop(s); });   // the microphone was gone: again at the next look

  let rest = Buffer.alloc(0), busy = false;
  async function work() {
    if (busy) return;
    busy = true;
    try {
      while (s.waiting.length && !s.stopped) {
        if (s.waiting.length > MAX_BEHIND * 10) { log("too slow, skipping ahead"); s.waiting.splice(0, s.waiting.length - 5); }
        await s.follower.hear(s.waiting.shift());
      }
    } catch (e) { log("follower: " + e.message); stop(s); }
    busy = false;
    if (s.stopped) s.follower.close();
  }
  s.ffmpeg.stdout.on("data", (d) => {
    s.arrived = Date.now();
    rest = Buffer.concat([rest, d]);
    for (; rest.length >= BLOCK; rest = rest.subarray(BLOCK)) {
      const x = new Float32Array(BLOCK / 2);
      for (let i = 0; i < x.length; i++) x[i] = rest.readInt16LE(i * 2) / 32768;
      s.waiting.push(x);
    }
    work();
  });
  s.finish = work;
  log("listening");
}
function stop(s) {
  if (s.stopped) return;
  s.stopped = true;
  if (session === s) session = null;
  tell({ hide: true, at: Date.now() });
  if (s.ffmpeg) s.ffmpeg.kill();
  if (s.finish) s.finish();                   // lets go of the model once the last block is done
  log("stopped listening");
}

let looking = false;
async function look() {
  if (looking) return;
  looking = true;
  try {
    const w = await wanted();
    if (w && !session) await start();
    if (w === false && session) stop(session);
  } catch (e) { log(e.message); if (session) stop(session); }
  looking = false;
}
process.on("unhandledRejection", (e) => log("unexpected error: " + ((e && e.message) || e)));
setInterval(() => { if (session && Date.now() - session.arrived < 5e3) tell({ alive: true }); }, 5e3);
setInterval(look, 10e3);
look();
