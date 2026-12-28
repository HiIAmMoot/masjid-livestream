// Serves the screens, the dashboard and the Looks page, only on this PC.
//   /api/state     the livestream of now: kind, topic, speaker, time
//   /api/content   save topic and speaker       /api/suggest   translation suggestion
//   /api/isha      the Isha time of a day, for Taraweeh
//   /api/flyer     keep a flyer; /flyer/<name> shows it
//   /api/looks     colours, texts, images       /api/youtube   put the title on YouTube, only after a click
//   /api/level     loudness of the microphone   /api/qr        QR code
//   /api/on        go to another livestream of this evening     /api/delay  how far the stream runs behind, from the agent
//   /api/verse     the word that is recited: from quran/listen.js to verses.html
// Run: node server/server.js [port]
const http = require("http");
const fs = require("fs");
const path = require("path");
const keys = require("./keys");
const masjid = require("./masjid");
const youtube = require("./youtube");
const { createYoutubeTitle } = require("./youtube-title");
const { createJumuahTime } = require("./jumuah-time");
const { createIshaTime } = require("./isha-time");
const { createStudio } = require("../studio");
const { createStreams, friday, KINDS } = require("./streams");
const { createFundraiser } = require("./fundraiser");
const { createVerse } = require("./verse");

const PORT = Number(process.argv[2] || process.env.GRAPHICS_PORT) || 8765;
const PAGES = path.join(masjid.ROOT, "graphics");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".json": "application/json" };
const jumuahTime = createJumuahTime(() => masjid.config().jumuah);
const isha = createIshaTime(() => ({ ...masjid.config().taraweeh, language: masjid.config().language }));
const titles = () => createYoutubeTitle(masjid.config());
const fundraiser = createFundraiser({ config: masjid.config, file: process.env.FUNDRAISER_FILE || path.join(masjid.ROOT, ".fundraiser.json") });
const refuse = (code, message) => Object.assign(new Error(message), { code });

// ---------- the livestream of now ----------
const streams = createStreams({ file: process.env.CONTENT_FILE || path.join(masjid.ROOT, ".content.json"), speaker: () => masjid.config().speakers[0] || ["", ""] });
async function state(kind) {
  const [j] = await Promise.all([jumuahTime(), refreshTaraweeh()]), now = kind || streams.current(j.time), c = streams.content(now);
  if (KINDS[now].night && !c.time && isha.ready()) Object.assign(c, { autoTime: true, time: (await isha.ishaTime(c.date)).time }); // nothing saved yet
  return { ...c, kinds: KINDS, time: now === "jumuah" ? j.time : c.time,
    // the jumuah time, for the agent and the dashboard, whatever livestream is on
    prepared: streams.prepared(), delay: masjid.config().delay[now] || 0, verse: verse.status(),
    times: { jumuah: j.time }, ishaFromWebsite: !!isha.ready(), timesSource: j.source, timesError: j.error, looks: masjid.version(),
    links: masjid.config().links,
    // the jumuah next week: the time is today's (a website mostly shows the current week only)
    next: now === "jumuah" ? { date: friday(new Date(Date.now() + 7 * 864e5)), time: j.time } : null };
}

// How far the stream runs behind. The agent says what it really set; without an agent it is what masjid.json says.
let delayed = null;
function wait() {
  const { delay } = masjid.config(), now = delayed && Date.now() - delayed.at < 30e3 ? delayed.seconds : delay.taraweeh || 0;
  return now + delay.camera;
}
const verse = createVerse({ wait });
let versesOn = 0;

// A saved Taraweeh with the time from the website follows the website
async function refreshTaraweeh() {
  const c = streams.content("taraweeh");
  if (!c.autoTime || !isha.ready()) return;
  const { time } = await isha.ishaTime(c.date);
  if (time) streams.setTime("taraweeh", time);
}
async function save(b) {
  if (Object.hasOwn(KINDS, b.kind || "") && KINDS[b.kind].night && b.autoTime) {
    if (!isha.ready()) throw new Error("No website for the Isha time in masjid.json");
    const before = streams.content(b.kind), { time, error } = await isha.ishaTime(String(b.date));
    b.time = time || (before.autoTime && before.date === b.date ? before.time : null);
    if (!b.time) throw new Error(error + ": type the time in");
  }
  streams.save(b.kind, b);
  return state(b.kind);
}
const content = async (kind) => streams.content(Object.hasOwn(KINDS, kind || "") ? kind : streams.current((await jumuahTime()).time));

// ---------- YouTube ----------
// Upcoming and live broadcasts (never finished ones). Reads only.
async function broadcasts() {
  const get = (broadcastStatus) => youtube.api("liveBroadcasts", { part: "snippet,status", broadcastStatus, maxResults: "50" });
  const [active, upcoming] = await Promise.all([get("active"), get("upcoming")]), list = new Map(); // by id: one that is just starting can be in both
  for (const [status, r] of [["live", active], ["upcoming", upcoming]]) for (const b of r.items || []) {
    if (list.has(b.id) || /^(complete|revoked)$/.test(b.status && b.status.lifeCycleStatus)) continue;
    list.set(b.id, { id: b.id, title: b.snippet.title, status, start: b.snippet.scheduledStartTime || null, link: "https://youtu.be/" + b.id });
  }
  return [...list.values()];
}
// Only the title the user saw, over the title the user saw
async function setYoutubeTitle({ kind, id, title, currentTitle }) {
  const t = titles(), { title: wanted, full } = t.youtubeTitle(await content(kind));
  if (title !== wanted) throw refuse(409, "The new title has changed in the meantime");
  if (!(await broadcasts()).some((b) => b.id === id)) throw refuse(404, "Broadcast not found");
  const video = ((await youtube.api("videos", { part: "snippet", id })).items || [])[0];
  if (!video) throw refuse(404, "Broadcast not found");
  const old = video.snippet;
  if (old.title !== currentTitle) throw refuse(409, "The title on YouTube has changed in the meantime");
  // The update replaces the whole snippet: whatever is not sent along is wiped
  const snippet = { title };
  for (const k of ["description", "tags", "categoryId", "defaultLanguage", "defaultAudioLanguage"]) if (old[k] !== undefined) snippet[k] = old[k];
  snippet.defaultAudioLanguage ??= masjid.config().youtube.spokenLanguage || "ar"; // else YouTube fills in English by itself
  if (full !== title) snippet.description = t.withFullTitle(old.description, full);
  if (title === old.title && snippet.description === old.description) return { title };
  return { title: (await youtube.api("videos", { part: "snippet" }, { id, snippet })).snippet.title };
}

// ---------- translation suggestions (Cloudflare Workers AI) ----------
// Never filled in automatically: the user takes a suggestion over with a button. Known speakers come from masjid.json.
async function suggest({ text, from, kind }) {
  text = String(text || "").trim().slice(0, 300);
  if (!text) return { suggestion: null };
  const c = masjid.config(), arabic = from === "ar";
  if (kind === "speaker") {
    const hit = c.speakers.find(([own, ar]) => (arabic ? ar : own).toLowerCase() === text.toLowerCase());
    if (hit) return { suggestion: hit[arabic ? 0 : 1], source: "list" };
  }
  const { CF_ACCOUNT_ID: account, CF_AI_TOKEN: token } = keys.env();
  if (!account || !token) throw new Error("CF_ACCOUNT_ID and CF_AI_TOKEN are missing in keys/.env");
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/run/@cf/meta/m2m100-1.2b`, {
    method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, signal: AbortSignal.timeout(20e3),
    body: JSON.stringify({ text, source_lang: arabic ? "ar" : c.language, target_lang: arabic ? c.language : "ar" }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.success) throw new Error("Workers AI: " + ((j.errors && j.errors[0] && j.errors[0].message) || r.status));
  return { suggestion: String((j.result && j.result.translated_text) || "").trim() || null, source: "workers-ai" };
}

// ---------- microphone level ----------
// Server-Sent Events, about 12 a second, only while a page is listening. Only the microphone itself, never the whole mix.
const listeners = new Set();
let levels = null, studio = null, studioKey = "";
function mic() {
  const s = masjid.config().studio, k = JSON.stringify(s);
  if (k !== studioKey) { if (studio) studio.close(); studioKey = k; studio = createStudio({ ...s, password: keys.env().OBS_PASSWORD, log() {} }); }
  return studio.level(s.inputs.mic).then(async (l) => {
    if (l.level) return l;
    const later = await studio.level(s.inputs.micDelayed);   // the one in use when the stream runs behind
    return later.level ? later : l;
  });
}
function startLevels() {
  if (levels) return;
  const tick = async () => {
    let l; try { l = await mic(); } catch { l = { level: null, source: "no-studio" }; }
    l = { ...l, verses: Date.now() - versesOn < 90e3 };
    for (const res of listeners) res.write(`data: ${JSON.stringify(l)}\n\n`);
    levels = listeners.size ? setTimeout(tick, 80) : null;
  };
  levels = setTimeout(tick, 0);
}

// ---------- HTTP ----------
function body(req, max) {
  return new Promise((resolve, reject) => {
    const parts = []; let n = 0;
    req.on("data", (d) => { n += d.length; if (n > max) { reject(refuse(413, "Too large")); req.destroy(); } else parts.push(d); });
    req.on("end", () => resolve(Buffer.concat(parts))); req.on("error", reject);
  });
}
async function json(req) { try { return JSON.parse((await body(req, 60e3)).toString("utf8") || "{}") || {}; } catch (e) { if (e.code) throw e; return {}; } }
function sendJson(res, code, x) { res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(JSON.stringify(x)); }
// For everything that changes something: only from our own page
function own(req, res, type) {
  const { origin } = req.headers;
  if (origin && ![`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`].includes(origin)) { sendJson(res, 403, { error: "Not allowed" }); return false; }
  if (!type.test(req.headers["content-type"] || "")) { sendJson(res, 415, { error: "Wrong type" }); return false; }
  return true;
}
const JSON_ONLY = /^application\/json\b/i;

async function handle(req, res) {
  const url = new URL(req.url, "http://localhost"), p = url.pathname, post = req.method === "POST";
  // An error becomes a short message for the page
  const answer = async (fn, code = 400) => { try { sendJson(res, 200, await fn()); } catch (e) { sendJson(res, typeof e.code === "number" ? e.code : code, { error: String(e.message || e) }); } };

  if (p === "/api/state") { const k = url.searchParams.get("kind"); return sendJson(res, 200, await state(Object.hasOwn(KINDS, k || "") ? k : null)); }
  if (p === "/api/level") {
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
    listeners.add(res); req.on("close", () => listeners.delete(res));
    return startLevels();
  }
  if (p === "/api/qr") {
    // Error correction H, so the icon in the middle does not break scanning
    const data = (url.searchParams.get("data") || "").slice(0, 500);
    if (!/^https?:\/\//i.test(data)) { res.writeHead(400); return res.end("http(s) links only"); }
    const svg = await require("qrcode").toString(data, { type: "svg", errorCorrectionLevel: "H", margin: 0, color: { dark: (/^[0-9a-f]{6}$/i.test(url.searchParams.get("color") || "") ? "#" + url.searchParams.get("color") : masjid.config().looks.colors.ink) + "ff", light: "#00000000" } });
    res.writeHead(200, { "content-type": "image/svg+xml", "cache-control": "no-cache" });
    return res.end(svg);
  }
  if (p === "/api/suggest" && post) return own(req, res, JSON_ONLY) && answer(async () => { try { return await suggest(await json(req)); } catch (e) { return { suggestion: null, error: String(e.message || e) }; } });
  if (p === "/api/content" && post) return own(req, res, JSON_ONLY) && answer(async () => { return save(await json(req)); });
  if (p === "/api/on" && post) return own(req, res, JSON_ONLY) && answer(async () => {
    const b = await json(req);
    if (typeof b.verses === "boolean") { versesOn = b.verses ? Date.now() : 0; return { ok: true }; } // from the agent: the verse bar is in or out
    streams.choose(b.kind); return state();
  });
  if (p === "/api/delay" && post) return own(req, res, JSON_ONLY) && answer(async () => { const { seconds } = await json(req); if (!(seconds >= 0 && seconds <= 15)) throw new Error("Invalid data"); delayed = { seconds, at: Date.now() }; return { ok: true }; });
  if (p === "/api/verse" && post) return own(req, res, JSON_ONLY) && answer(async () => verse.hear(await json(req)));
  if (p === "/api/verse") {
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
    req.on("close", () => verse.leave(res));
    return verse.listen(res);
  }
  if (p === "/api/isha" && !post) return answer(() => { const d = url.searchParams.get("date"); if (!/^\d{4}-\d\d-\d\d$/.test(d || "") || Number.isNaN(+new Date(d + "T12:00:00"))) throw new Error("Pick a date"); return isha.ishaTime(d); });
  if (p === "/api/flyer" && post) return own(req, res, /^image\//i) && answer(async () => streams.saveFlyer(await body(req, 25e6)));
  if (p === "/api/youtube" && !post) return answer(async () => {
    try { const c = await content(url.searchParams.get("kind")); return { broadcasts: await broadcasts(), newTitle: titles().youtubeTitle(c).title, kind: c.kind, date: c.date }; } catch (e) { return { error: String(e.message || e) }; }
  });
  if (p === "/api/youtube") return own(req, res, JSON_ONLY) && answer(async () => setYoutubeTitle(await json(req)), 502);
  if (p === "/api/fundraiser/rows" && !post) return answer(() => fundraiser.rows());
  if (p === "/api/fundraiser" && !post) return answer(() => fundraiser.read());
  if (p === "/api/fundraiser") return own(req, res, JSON_ONLY) && answer(async () => fundraiser.save(await json(req)));
  if (p === "/api/looks" && !post) return sendJson(res, 200, masjid.forPages());
  if (p === "/api/looks") return own(req, res, JSON_ONLY) && answer(async () => masjid.saveLooks(await json(req)));
  if (p === "/api/looks/image" && post) return own(req, res, /^image\//i) && answer(async () => masjid.saveImage(url.searchParams.get("name"), await body(req, 10e6)));

  const send = (type, data, cache = "no-cache") => { res.writeHead(200, { "content-type": type, "cache-control": cache, ...(type === "image/svg+xml" && { "content-security-policy": "script-src 'none'" }) }); res.end(data); };
  if (p === "/theme.css") return send(TYPES[".css"], masjid.css());
  if (p === "/masjid.js") return send(TYPES[".js"], `window.MASJID = ${JSON.stringify(masjid.forPages()).replace(/</g, "\\u003c")};\n`);
  const img = /^\/assets\/([a-z]+)$/.exec(p);
  if (img) { const i = masjid.image(img[1]); if (!i) { res.writeHead(404); return res.end("not found"); } return send(i.type, fs.readFileSync(i.file)); }

  if (p.startsWith("/flyer/")) { const f = streams.flyer(p.slice(7)); if (!f) { res.writeHead(404); return res.end("not found"); } return send(TYPES[path.extname(f)], fs.readFileSync(f), "max-age=86400"); }

  // Own donation overlay: its files are served as they are
  const { overlay } = masjid.config().fundraiser;
  if (p === "/fundraiser.html" && overlay) { res.writeHead(302, { location: `/${overlay}`, "cache-control": "no-store" }); return res.end(); }

  // A page of the masjid itself goes before the standard one
  let f = path.normalize(decodeURIComponent(p)).replace(/^([\\/])+/, "");
  if (!f || f.endsWith(path.sep)) f += "index.html";
  for (const root of [path.join(masjid.DIR, "graphics"), PAGES]) {
    const file = path.join(root, f);
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return send(TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", fs.readFileSync(file));
  }
  res.writeHead(404); res.end("not found");
}

process.on("unhandledRejection", (e) => console.error("unexpected error:", e));
http.createServer(async (req, res) => {
  try { await handle(req, res); }
  catch (e) { console.error(req.method, req.url, e); if (!res.headersSent) res.writeHead(e instanceof URIError ? 400 : 500); res.end(); }
}).listen(PORT, "127.0.0.1", () => console.log(`${masjid.config().name}: screens on http://localhost:${PORT}/`));
