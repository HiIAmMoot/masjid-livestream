// Operates the studio (vMix or OBS) during a livestream.
//   Buttons on the control page always act, for every kind of livestream.
//   Jumuah and Taraweeh can also run by themselves, each only when its "Automatic" is on (off by default):
//     T − 10 min  check the studio            T = the start time (the adhan; Taraweeh: of Isha)
//     T − 5  min  intro on, mic off, stream on; at the jumuah the Quran plays
//     T           mic on, Quran fades out
//     T + 10 s    picture
//     outro       by button; 60 s later stream off and mic off. Jumuah safety net: outro at T + 90 min.
//   The times are in masjid.json (timing).
//   Several livestreams on one evening, say a lecture and then Taraweeh: one button goes to the next, the stream stays on.
//   Per kind of livestream picture and sound can run behind (masjid.json, delay); that is set as soon as that kind is on.
// What is on and when comes from the graphics server (/api/state).
//
// Run:   node agent/agent.js               (control page: http://127.0.0.1:8766/)
//        node agent/agent.js --practice    (the studio is only read, actions are logged)
// Tests: AGENT_CLOCK=2026-12-25T12:39:30 AGENT_SPEED=10 VMIX_API=http://127.0.0.1:8099/api node agent/agent.js
const http = require("http");
const fs = require("fs");
const path = require("path");
const { AsyncLocalStorage } = require("async_hooks");
const { createStudio } = require("../studio");
const masjid = require("../server/masjid");
const keys = require("../server/keys");
const T = require("./timeline");

const PORT = Number(process.env.AGENT_PORT) || 8766;
const GRAPHICS = (process.env.GRAPHICS_URL || `http://127.0.0.1:${process.env.GRAPHICS_PORT || 8765}`).replace(/\/$/, "");
const STATE_FILE = process.env.AGENT_STATE || path.join(__dirname, ".state.json");
const LOG_DIR = process.env.AGENT_LOGS || path.join(__dirname, "logs");
const PRACTICE = process.argv.includes("--practice");
const { studio: STUDIO, timing: TIMING, delay: DELAY } = masjid.config(); // a change needs a restart: never in the middle of a livestream
const INPUT = STUDIO.inputs;
const REQUIRED = [INPUT.intro, INPUT.picture, INPUT.title, INPUT.outro, INPUT.mic];
const BARS = [INPUT.title, INPUT.fundraiser, INPUT.verses]; // all at the bottom of the picture: one at a time
const DELAYS = Object.entries(DELAY).some(([k, v]) => k !== "camera" && v > 0);

// ---------- clock (can be faked for tests) ----------
const realStart = Date.now();
const fakeStart = process.env.AGENT_CLOCK ? new Date(process.env.AGENT_CLOCK).getTime() : null;
const speed = Number(process.env.AGENT_SPEED) || 1;
const now = () => new Date(fakeStart ? fakeStart + (Date.now() - realStart) * speed : Date.now());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms / speed));

// ---------- log ----------
const recent = [];
function log(msg) {
  const t = now(), line = `${t.toLocaleTimeString("en-GB")} ${msg}`;
  console.log(line);
  recent.push(line); if (recent.length > 200) recent.shift();
  try { fs.mkdirSync(LOG_DIR, { recursive: true }); fs.appendFileSync(path.join(LOG_DIR, T.dayKey(t) + ".log"), line + "\n"); } catch { /* log file is optional */ }
}

// ---------- persistent state ----------
// endAt: when the stream stops after the outro, for whatever livestream it was
let store = { automatic: {}, lastJumuah: null, endAt: null, days: {} };
try { store = { ...store, ...JSON.parse(fs.readFileSync(STATE_FILE, "utf8").replace(/^\uFEFF/, "")) }; }
catch (e) { if (e.code !== "ENOENT") console.error(`Warning: ${STATE_FILE} is unreadable, starting with Automatic off:`, e.message); }
function save() {
  for (const k of Object.keys(store.days).sort().slice(0, -12)) delete store.days[k];
  fs.writeFileSync(STATE_FILE + ".tmp", JSON.stringify(store, null, 2));
  fs.renameSync(STATE_FILE + ".tmp", STATE_FILE);
}

// ---------- what is on ----------
let jumuah = { time: store.lastJumuah, source: store.lastJumuah ? "last known" : null, error: null };
let live = { kind: "jumuah", date: null, time: null, prepared: [], verse: null };
async function refresh() {
  try {
    const s = await (await fetch(GRAPHICS + "/api/state", { signal: AbortSignal.timeout(10e3) })).json();
    const before = live;
    live = { kind: s.kind, date: s.date, time: s.time, name: s.kinds[s.kind].name, prepared: s.prepared || [], verse: s.verse || null };
    if (before.date && before.kind !== live.kind) went(before.kind);
    if (DELAYS && delay.now !== null) tellDelay();
    const t = s.times && s.times.jumuah;
    if (!t) throw new Error(s.timesError || "no jumuah time");
    jumuah = { time: t, source: s.timesSource || "graphics", error: s.timesError || null };
    if (store.lastJumuah !== t) { store.lastJumuah = t; save(); }
  } catch (e) { jumuah = { ...jumuah, error: "graphics server: " + (e.message || e) }; }
}
// The livestream of now. T only when it can run by itself today.
function session() {
  const n = now(), kind = live.kind;
  if (kind === "jumuah") return { kind, key: T.dayKey(n), T: T.isFriday(n) && jumuah.time ? T.startDate(T.dayKey(n), jumuah.time) : null };
  const night = T.dayKey(new Date(n - 6 * 3600e3)); // until 6:00 it is still the evening before
  const today = live.date === night || live.date === T.dayKey(n);
  return { kind, key: `${today ? live.date : night} ${kind}`, T: T.AUTOMATIC.includes(kind) && today && live.time ? T.startDate(live.date, live.time) : null };
}
// From one livestream to the next while the stream is on: its intro and start are behind us already, they would cut off the picture and the mic.
// The jumuah always runs its own steps.
function went(from) {
  const s = session();
  if (!st.streaming || from === "jumuah" || s.kind === "jumuah") return;
  for (const id of ["check", "intro", "start", "picture"]) dayOf(s).done[id] ||= now().toISOString();
  log(`From ${from} to ${s.kind}, the stream stays on`); save();
}
const dayOf = (s) => (store.days[s.key] ||= { done: {}, skipped: {}, errors: {}, skipStream: false });

// ---------- studio actions ----------
const studio = createStudio({ ...STUDIO, password: keys.env().OBS_PASSWORD, practice: PRACTICE, log });
let st = { ok: false, error: "starting" };
let quranVolume = null;

// Every studio call in a step or button goes through act(): it records failures instead of stopping,
// so one missing input (say the Quran) never keeps the mic off.
// A step only counts as failed (and is retried) when nothing at all worked.
const run = new AsyncLocalStorage();
async function act(fn, ...args) {
  const r = run.getStore();
  try { await studio[fn](...args); if (r) r.ok++; }
  catch (e) {
    if (!r) throw e;
    r.errors.push(e.message); log("Failed: " + e.message);
  }
}
async function attempt(fn) {
  const r = { ok: 0, errors: [] };
  await run.run(r, fn);
  return r;
}

const isOn = (overlay) => !!st.overlays && st.overlays.includes(overlay);
async function overlaysOut(except) { for (const o of BARS) if (o !== except && isOn(o)) await act("overlay", o, false); }
async function bar(name, on) { if (on) await overlaysOut(name); await act("overlay", name, on); }

// ---------- how far the stream runs behind ----------
// now: seconds that are set in the studio, null = not known (just started, or the studio was away)
const delay = { now: null, error: null };
// Without cameras only the sound runs behind. A camera that is on but not in the list would get out of step, so that is refused.
const NO_CAMERA = INPUT.picture === "NO-CAMERA";
const has = (name) => !!(st.inputs && st.inputs[name]);
const twoMics = () => STUDIO.type === "vmix" && has(INPUT.micDelayed);
const micName = () => (delay.now > 0 && twoMics() ? INPUT.micDelayed : INPUT.mic);
const micOn = () => [INPUT.mic, ...(twoMics() ? [INPUT.micDelayed] : [])].some((m) => has(m) && !st.inputs[m].muted);
async function micSound(on) {
  const use = micName(), other = use === INPUT.mic ? INPUT.micDelayed : INPUT.mic;
  await act("sound", use, on);
  if (twoMics() && !st.inputs[other].muted) await act("sound", other, false);
}
// The no-camera screen makes room for the verses. Told at once when it changes, and again every 30 s
let toldVerses = null, toldAt = 0;
function tellVerses() {
  const on = isOn(INPUT.verses);
  if (!st.ok || (on === toldVerses && Date.now() - toldAt < 30e3) || (!on && !toldVerses)) return;
  toldVerses = on; toldAt = Date.now();
  fetch(GRAPHICS + "/api/on", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ verses: on }), signal: AbortSignal.timeout(5e3) }).catch(() => { toldAt = 0; });
}
function tellDelay() {
  fetch(GRAPHICS + "/api/delay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ seconds: delay.now }), signal: AbortSignal.timeout(5e3) }).catch(() => {});
}
// Picture and sound together or not at all
async function setDelay() {
  const seconds = DELAY[live.kind] || 0;
  if (!DELAYS || !live.date) return;
  if (delay.now === seconds) { delay.error = null; return; }
  if (!seconds && delay.now === null && ((!STUDIO.cameras.length && !NO_CAMERA) || (STUDIO.type === "vmix" && !twoMics()))) { delay.now = 0; return tellDelay(); } // nothing there to set
  try {
    if (!STUDIO.cameras.length && !NO_CAMERA) throw new Error("no cameras in masjid.json");
    if (STUDIO.type === "vmix" && !twoMics()) throw new Error(`${INPUT.micDelayed} is missing in vMix`);
    const on = micOn();
    await studio.delay({ picture: seconds, sound: seconds + DELAY.camera });
    delay.now = seconds; delay.error = null;
    if (STUDIO.type === "vmix" && on) await micSound(true);
    log(`The stream runs ${seconds} s behind`);
  } catch (e) {
    if (delay.error !== e.message) log("Delay not set: " + e.message);
    delay.error = e.message; if (delay.now === null) delay.now = 0;
    delay.retry = Date.now() + 10e3;
  }
  tellDelay();
}
async function quranStart() {
  const k = st.inputs && st.inputs[INPUT.quran];
  if (!k) return log(`No Quran input (${INPUT.quran}), the intro is silent`);
  quranVolume = k.volume;
  await act("play", INPUT.quran);
}
// The studio can pause the Quran at the end of a transition (seen in vMix, 22-12-2026). Check afterwards, play again if needed.
async function quranCheck(day) {
  for (const wait of [1500, 2000, 3000]) {
    await sleep(wait);
    if (day.done.start || day.done.outro) return;
    const k = ((await studio.status()).inputs || {})[INPUT.quran];
    if (k && k.state !== "Running") { log("The Quran had stopped, playing again"); await act("resume", INPUT.quran); }
  }
}
async function quranStop() {
  const k = st.inputs && st.inputs[INPUT.quran];
  if (!k) return;
  // agent restarted after the intro: take the volume as it is now
  if (quranVolume === null && k.volume > 0) quranVolume = k.volume;
  await act("fade", INPUT.quran, 0, 3000);
  await sleep(3200);
  await act("pause", INPUT.quran);
  await act("sound", INPUT.quran, false);
  await act("volume", INPUT.quran, quranVolume ?? 100); // back to its own volume, ready for next time
}

const STEPS = {
  async check() {
    const s = await studio.status();
    if (!s.ok) throw new Error(s.error);
    const missing = REQUIRED.filter((n) => !s.inputs[n]);
    log(missing.length ? `Warning, missing in ${studio.name}: ${missing.join(", ")}` : "Check: all inputs present");
  },
  async intro(day, kind) {
    await overlaysOut();
    await act("show", INPUT.intro);
    await micSound(false);
    if (kind === "jumuah") {
      await quranStart();
      if (!PRACTICE) run.exit(() => quranCheck(day).catch((e) => log("Quran check: " + e.message)));
    }
    if (!st.streaming) await act("stream", true);
  },
  async start(day, kind) {
    await micSound(true); // first, so the start of the adhan is never lost
    if (kind === "jumuah") run.exit(() => quranStop().catch((e) => log("Quran fade-out: " + e.message)));
  },
  async picture(day, kind) {
    await act("show", INPUT.picture);
    if (kind === "taraweeh" && has(INPUT.verses)) await bar(INPUT.verses, true);
  },
  async outro() {
    await overlaysOut();
    await act("show", INPUT.outro);
    store.endAt = new Date(now().getTime() + TIMING.endSeconds * 1e3).toISOString();
  },
};
async function end() {
  await act("stream", false);
  await micSound(false);
}

async function runStep(step, day, kind, why) {
  log(`${why}: ${step.label}`);
  const r = await attempt(() => STEPS[step.id](day, kind));
  if (r.errors.length && !r.ok) throw new Error(r.errors[0]);
  day.done[step.id] = now().toISOString();
  if (r.errors.length) day.errors[step.id] = r.errors.join("; "); else delete day.errors[step.id];
  save();
}

// ---------- the loop ----------
const lastTry = {};
const retry = (id) => { if (lastTry[id] && Date.now() - lastTry[id] < 5e3 / speed) return false; lastTry[id] = Date.now(); return true; };
let busy = false;
async function tick() {
  if (busy) return;
  busy = true;
  try {
    st = await studio.status();
    if (!st.ok) delay.now = null; // back with the settings of its own file
    else if (!(delay.retry > Date.now())) await setDelay();
    tellVerses();
    const n = now();
    if (store.endAt && n >= new Date(store.endAt) && st.ok && retry("end")) {
      log("Automatic: stream off, mic off");
      const r = await attempt(end);
      if (r.ok) { store.endAt = null; save(); }
    }
    const s = session();
    if (!s.T) return;
    const day = dayOf(s);
    for (const step of T.due(T.steps(s.kind, TIMING), s.T, n, day, { automatic: !!store.automatic[s.kind] })) {
      if (!st.ok) { // studio gone: say so once, try again as soon as it is back
        if (day.errors[step.id] !== st.error) { day.errors[step.id] = st.error; save(); log(`Waiting for ${studio.name} for ${step.label}: ${st.error}`); }
        break;
      }
      if (!retry(s.key + step.id)) break;
      try { await runStep(step, day, s.kind, n > new Date(step.at.getTime() + 30e3) ? "Caught up" : "Automatic"); }
      catch (e) {
        day.errors[step.id] = e.message; save();
        log(`Error in ${step.label}: ${e.message} (retrying)`);
        break; // keep the order: the next step waits until this one worked
      }
    }
  } finally { busy = false; }
}

// ---------- buttons ----------
const today = () => dayOf(session());
async function switchTo(kind) {
  const r = await fetch(GRAPHICS + "/api/on", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind }), signal: AbortSignal.timeout(10e3) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "server error");
  await refresh();
}
const BUTTONS = {
  async switch({ kind }) {
    log("Button: go to " + kind);
    await switchTo(String(kind));
    await overlaysOut(live.kind === "taraweeh" ? INPUT.verses : null);
    delay.retry = 0; await setDelay();
    if (live.kind === "taraweeh" && has(INPUT.verses) && !isOn(INPUT.verses) && st.program !== INPUT.intro) await act("overlay", INPUT.verses, true);
  },
  async verses() { const on = !isOn(INPUT.verses); log("Button: verses " + (on ? "in" : "out")); await bar(INPUT.verses, on); },
  async auto({ on }) { const { kind } = session(); if (T.AUTOMATIC.includes(kind)) { store.automatic[kind] = !!on; log(`Automatic ${on ? "on" : "off"} (${kind})`); } },
  async skipStream({ on }) { today().skipStream = !!on; log("Skip livestream " + (on ? "on" : "off")); },
  async skip({ step }) { if (step === "end") store.endAt = null; else today().skipped[step] = true; log("Skipped: " + step); },
  async unskip({ step }) { delete today().skipped[step]; log("Planned again: " + step); },
  async intro() { log("Button: intro"); await overlaysOut(); await act("show", INPUT.intro); },
  async picture() {
    log("Button: picture"); await act("show", INPUT.picture);
    // the automatic switch would do the same; it no longer has to
    const s = session(), d = dayOf(s);
    if (s.T && !d.done.picture && now() >= new Date(s.T - 60e3)) d.done.picture = now().toISOString();
  },
  async title() { const on = !isOn(INPUT.title); log("Button: title bar " + (on ? "in" : "out")); await bar(INPUT.title, on); },
  async fundraiser() { const on = !isOn(INPUT.fundraiser); log("Button: donations " + (on ? "in" : "out")); await bar(INPUT.fundraiser, on); },
  async outro() { log("Button: outro"); await STEPS.outro(); today().done.outro = now().toISOString(); },
  async mic() {
    const on = !micOn();
    log("Button: mic " + (on ? "on" : "off"));
    await micSound(on);
  },
  async stream({ on }) { log("Button: stream " + (on ? "on" : "off")); await act("stream", !!on); },
  async panic() {
    log("PANIC: intro, mic muted, automatic off");
    store.automatic = {};
    await micSound(false);
    await overlaysOut();
    await act("show", INPUT.intro, { cut: true });
  },
};

// ---------- detection (listener/listen.py), shadow mode ----------
// The listener reports the phase of the jumuah it hears. That is only shown and logged: it changes nothing in the studio.
const PHASES = ["waiting", "adhan", "khutbah1", "pause", "khutbah2", "iqama", "prayer", "end"];
const SHADOW = { end: "would go to the outro in 15 s" };
let listener = { at: 0 };
function detection(b) {
  if (b.error) { log("Listener: " + String(b.error).slice(0, 120)); return; }
  listener = { at: Date.now(), alive: b.alive !== false, db: Number.isFinite(b.db) ? b.db : null };
  if (!PHASES.includes(b.phase)) return;
  const day = today(), n = now(), ago = Number.isFinite(b.began) ? Math.max(0, b.began) : 0;
  (day.phases ||= []).push({ phase: b.phase, began: new Date(n.getTime() - ago * 1e3).toISOString(), at: n.toISOString(), evidence: String(b.evidence || "").slice(0, 120) });
  day.phases = day.phases.slice(-20);
  log(`Heard: ${b.phase} (${b.evidence || ""})${SHADOW[b.phase] ? "; shadow: " + SHADOW[b.phase] : ""}`);
  save();
}

function status() {
  const n = now(), s = session(), day = dayOf(s);
  const steps = s.T ? T.plan(T.steps(s.kind, TIMING), s.T, n, day) : [];
  if (store.endAt) steps.push({ id: "end", label: "Stream off, mic off", at: new Date(store.endAt), status: "planned" });
  return {
    now: n.toISOString(), practice: PRACTICE, kind: s.kind, name: live.name || "Jumuah", canRun: T.AUTOMATIC.includes(s.kind),
    // friday: the listener uses it to know that there is a jumuah today
    friday: s.kind === "jumuah" && T.isFriday(n), today: !!s.T, automatic: !!store.automatic[s.kind], skipStream: day.skipStream, jumuah,
    prepared: live.prepared, verse: s.kind === "taraweeh" ? live.verse : null, delay: DELAYS ? { seconds: delay.now || 0, error: delay.error } : null,
    steps: steps.map((x) => ({ id: x.id, label: x.label, at: x.at, status: x.status, doneAt: x.doneAt || null, error: day.errors[x.id] || null })),
    studio: st.ok ? { name: studio.name, ok: true, streaming: st.streaming, program: st.program, title: isOn(INPUT.title), fundraiser: isOn(INPUT.fundraiser), verses: isOn(INPUT.verses), mic: has(INPUT.mic) ? micOn() : null,
      missing: [...REQUIRED, ...(s.kind === "fundraiser" ? [INPUT.fundraiser] : []), ...(s.kind === "jumuah" ? [INPUT.quran] : []), ...(s.kind === "taraweeh" ? [INPUT.verses] : [])].filter((x) => !st.inputs[x]) } : { name: studio.name, ok: false, error: st.error },
    detection: { phases: day.phases || [], listening: !!listener.alive && Date.now() - listener.at < 15e3, db: listener.db ?? null },
    log: recent.slice(-40),
  };
}

// ---------- HTTP ----------
function readJson(req) {
  return new Promise((resolve) => {
    let b = "";
    req.on("data", (d) => { b += d; if (b.length > 10e3) req.destroy(); });
    req.on("end", () => { try { resolve(JSON.parse(b || "{}") || {}); } catch { resolve({}); } });
  });
}
const send = (res, code, body, type = "application/json; charset=utf-8") => {
  res.writeHead(code, { "content-type": type, "cache-control": "no-store" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/" && req.method === "GET") return send(res, 200, fs.readFileSync(path.join(__dirname, "control.html")), "text/html; charset=utf-8");
    if (url.pathname === "/language.js" && req.method === "GET") return send(res, 200, fs.readFileSync(path.join(__dirname, "..", "graphics", "language.js")), "text/javascript; charset=utf-8");
    if (url.pathname === "/api/status") return send(res, 200, status());
    if (req.method === "POST" && ["/api/do", "/api/detection"].includes(url.pathname)) {
      // JSON only: another web page cannot post that here without a CORS preflight, which is not answered
      if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) return send(res, 415, { error: "JSON only" });
      const body = await readJson(req);
      if (url.pathname === "/api/detection") { detection(body); return send(res, 200, { ok: true }); }
      const fn = Object.hasOwn(BUTTONS, body.action) && BUTTONS[body.action];
      if (!fn) return send(res, 400, { error: "unknown action" });
      st = await studio.status();
      let r;
      try { r = await attempt(() => fn(body)); save(); } catch (e) { log("Error: " + e.message); return send(res, 502, { error: e.message }); }
      st = await studio.status();
      return r.errors.length ? send(res, 502, { error: r.errors.join("\n"), status: status() }) : send(res, 200, status());
    }
    send(res, 404, { error: "not found" });
  } catch (e) {
    log("Server error: " + e.message);
    if (!res.headersSent) send(res, 500, { error: "server error" });
  }
}).listen(PORT, "127.0.0.1", () => log(`Agent on http://127.0.0.1:${PORT}/ for ${studio.name}${PRACTICE ? " (practice mode)" : ""}${fakeStart ? ` (test clock x${speed})` : ""}`));

process.on("unhandledRejection", (e) => log("Unexpected error: " + ((e && e.message) || e)));
refresh().then(tick);
setInterval(refresh, 5e3);
setInterval(tick, 250);
