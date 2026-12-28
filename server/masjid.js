// Everything that belongs to one masjid: masjid/masjid.json and masjid/assets. Without a masjid folder the example is used.
// A change made by hand in masjid.json is picked up by itself; a broken file never replaces the last good one.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const theme = require("../graphics/theme");
const LABELS = require("./labels");

const ROOT = path.join(__dirname, "..");
const DIR = path.resolve(process.env.MASJID_DIR || path.join(ROOT, "masjid"));
const EXAMPLE = path.join(ROOT, "example");
const FILE = () => (fs.existsSync(path.join(DIR, "masjid.json")) ? path.join(DIR, "masjid.json") : path.join(EXAMPLE, "masjid.json"));
const IMAGES = { logo: "Logo", emblem: "Emblem", pattern: "Pattern", thumbnail: "Thumbnail photo" };
const TYPES = { png: "image/png", svg: "image/svg+xml", jpg: "image/jpeg", webp: "image/webp" };
const INPUTS = { intro: "INTRO", picture: "NO-CAMERA", title: "TITLE-BAR", fundraiser: "FUNDRAISER", outro: "OUTRO", mic: "MIC", quran: "QURAN", verses: "VERSES", micDelayed: "MIC-DELAYED" };
const LINKS = ["whatsapp", "instagram", "facebook", "website"];
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const text = (s, max, what) => { if (typeof s !== "string" || [...s].length > max) throw new Error(`${what}: text of at most ${max} characters`); return s.trim(); };

// Fills in the defaults and refuses what cannot work
function complete(c) {
  const language = c.language || "en";
  const base = LABELS[language] || LABELS.en, labels = {};
  for (const k of Object.keys(LABELS.en)) {
    const l = (c.labels || {})[k] || base[k];
    if (!Array.isArray(l) || l.length !== 2) throw new Error(`Label ${k}: two texts, own language and Arabic`);
    labels[k] = l.map((t) => text(t, 80, `Label ${k}`));
  }
  const links = {};
  for (const k of LINKS) {
    links[k] = text((c.links || {})[k] || "", 300, `Link ${k}`);
    if (links[k] && !/^https?:\/\//i.test(links[k])) throw new Error(`Link ${k}: starts with https://`);
  }
  const studio = { type: "vmix", ...c.studio, inputs: { ...INPUTS, ...(c.studio || {}).inputs } };
  if (!["vmix", "obs"].includes(studio.type)) throw new Error('Studio: "vmix" or "obs"');
  const timing = { introMinutes: 5, pictureSeconds: 10, endSeconds: 60, outroMinutes: 90, ...c.timing };
  for (const [k, [min, max]] of Object.entries({ introMinutes: [1, 30], pictureSeconds: [0, 600], endSeconds: [5, 600], outroMinutes: [30, 110] })) {
    if (!(timing[k] >= min && timing[k] <= max)) throw new Error(`Timing ${k}: ${min} to ${max}`);
  }
  // Seconds the stream runs behind, per kind of livestream; camera: how much later the picture is than the sound by itself
  const delay = { camera: 0, ...c.delay };
  for (const [k, v] of Object.entries(delay)) if (!(typeof v === "number" && v >= 0 && v <= (k === "camera" ? 2 : 15))) throw new Error(`Delay ${k}: 0 to ${k === "camera" ? 2 : 15}`);
  studio.cameras = studio.cameras || [];
  if (!Array.isArray(studio.cameras) || studio.cameras.some((x) => typeof x !== "string")) throw new Error("Studio: cameras is a list of names");
  studio.fps = studio.fps || 30;
  if (!(studio.fps >= 10 && studio.fps <= 120)) throw new Error("Studio: fps from 10 to 120");
  // a donation overlay of the masjid's own: a page in masjid/graphics, used exactly as it is
  const overlay = (c.fundraiser || {}).overlay;
  if (overlay !== undefined && !/^[\w-]+(\/[\w-]+)*\.html$/.test(overlay)) throw new Error("Fundraiser overlay: a page in masjid/graphics, like my-overlay/index.html");
  return { ...c, name: text(c.name || "", 60, "Name"), nameAr: text(c.nameAr || "", 60, "Arabic name"), language,
    languageName: c.languageName || new Intl.DisplayNames("en", { type: "language" }).of(language),
    currency: c.currency || "EUR", studio, delay, timing, labels, links, looks: theme.check(c.looks), speakers: c.speakers || [], fundraiser: c.fundraiser || {}, jumuah: c.jumuah || {}, taraweeh: c.taraweeh || {}, youtube: c.youtube || {}, listener: c.listener || {} };
}

let last = { stamp: "", value: null };
function config() {
  try {
    const file = FILE(), stamp = file + fs.statSync(file).mtimeMs;
    if (stamp !== last.stamp) last = { stamp, value: complete(read(file)) };
  } catch (e) {
    if (!last.value) throw new Error("masjid.json: " + e.message);
    if (last.error !== e.message) { last.error = e.message; console.error("masjid.json not used, keeping the last good one:", e.message); }
  }
  return last.value;
}

// assets/logo.png, .svg, .jpg or .webp: the masjid's own, else the example's
function image(name) {
  if (!Object.hasOwn(IMAGES, name)) return null;
  for (const dir of [DIR, EXAMPLE]) for (const [ext, type] of Object.entries(TYPES)) {
    const file = path.join(dir, "assets", `${name}.${ext}`);
    if (fs.existsSync(file)) return { file, type };
  }
  return null;
}

// height / width of the pattern tile
function ratio() {
  const i = image("pattern");
  if (!i) return 1;
  const b = fs.readFileSync(i.file);
  if (i.type === TYPES.png) return b.readUInt32BE(20) / b.readUInt32BE(16) || 1;
  const m = /viewBox=["']\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(b.toString("utf8"));
  return m ? m[2] / m[1] : 1;
}

// Changes whenever something on the screens has to be drawn again
function version() {
  const h = crypto.createHash("sha1").update(JSON.stringify(shown()));
  for (const k of Object.keys(IMAGES)) { const i = image(k); if (i) h.update(i.file + fs.statSync(i.file).mtimeMs); }
  const own = path.join(DIR, "theme.css");
  if (fs.existsSync(own)) h.update(String(fs.statSync(own).mtimeMs));
  return h.digest("hex").slice(0, 10);
}
// the QR code at Taraweeh
const donate = () => { const d = String(config().taraweeh.donate || ""); return /^https?:\/\//i.test(d) ? d : ""; };
function shown() {
  const { name, nameAr, language, languageName, currency, labels, links, looks, speakers } = config();
  return { name, nameAr, language, languageName, currency, labels, links, looks, speaker: speakers[0] || ["", ""], donate: donate() };
}
// standard: the standard texts, for "reset" on the Looks page
const forPages = () => ({ ...shown(), standard: LABELS[config().language] || LABELS.en, ratio: ratio(), version: version(), ownOverlay: !!config().fundraiser.overlay, controlPort: Number(process.env.AGENT_PORT) || 8766 });   // for the pages: nothing about the studio or keys

function css() {
  const own = path.join(DIR, "theme.css");                                     // extra CSS of the masjid, last so it wins
  return theme.css(config().looks, { version: version(), ratio: ratio() }) + (fs.existsSync(own) ? fs.readFileSync(own, "utf8") : "");
}

// ---------- the Looks page ----------
// Only these can be changed there; the rest of masjid.json stays as it is
function saveLooks(b) {
  const file = FILE(), now = read(file), next = { ...now };
  for (const k of ["name", "nameAr", "looks", "labels", "links"]) if (b[k] !== undefined) next[k] = b[k];
  const ok = complete(next);
  Object.assign(next, { name: ok.name, nameAr: ok.nameAr, looks: ok.looks, links: ok.links });
  // only labels that differ from the standard ones, so a better standard text still comes through later
  const base = LABELS[ok.language] || LABELS.en;
  next.labels = Object.fromEntries(Object.entries(ok.labels).filter(([k, l]) => l.join("|") !== base[k].join("|")));
  fs.mkdirSync(DIR, { recursive: true });
  const target = path.join(DIR, "masjid.json");
  fs.writeFileSync(target + ".tmp", JSON.stringify(next, null, 2) + "\n");
  fs.renameSync(target + ".tmp", target);
  return forPages();
}

function saveImage(name, data) {
  if (!Object.hasOwn(IMAGES, name)) throw new Error("Unknown image");
  const head = data.subarray(0, 12), start = data.subarray(0, 500).toString("utf8").replace(/^\uFEFF/, "").trimStart();
  const ext = head.readUInt32BE(0) === 0x89504e47 ? "png" : head.readUInt16BE(0) === 0xffd8 ? "jpg"
    : head.toString("latin1", 0, 4) === "RIFF" && head.toString("latin1", 8, 12) === "WEBP" ? "webp" : /^(<\?xml|<!--|<svg)/i.test(start) && /<svg[\s>]/i.test(data.toString("utf8")) ? "svg" : null;
  if (!ext) throw new Error("PNG, JPG, WebP or SVG only");
  if (name === "pattern" && !["png", "svg"].includes(ext)) throw new Error("Pattern: PNG or SVG only");
  const dir = path.join(DIR, "assets"), old = path.join(dir, "previous");
  fs.mkdirSync(old, { recursive: true });
  const target = path.join(dir, `${name}.${ext}`);
  fs.writeFileSync(target + ".tmp", data);
  for (const e of Object.keys(TYPES)) {                                         // the old one is kept, not thrown away
    const f = path.join(dir, `${name}.${e}`);
    if (fs.existsSync(f)) fs.renameSync(f, path.join(old, `${name}-${new Date().toISOString().replace(/[:.]/g, "-")}.${e}`));
  }
  fs.renameSync(target + ".tmp", target);
  return forPages();
}

module.exports = { config, complete, image, css, forPages, version, saveLooks, saveImage, DIR, ROOT, IMAGES, LINKS };
