// The kinds of livestream, and what is saved for each: topic, speaker, date and start time.
// Several can be prepared; date and time decide which one is on (see current).
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const KINDS = {
  jumuah: { name: "Jumuah" },
  lecture: { name: "Lecture", flyer: true, countdown: false },
  fundraiser: { name: "Fundraiser", flyer: true },
  taraweeh: { name: "Taraweeh", night: true, start: "Isha adhan" },
  eid: { name: "Eid prayer", titles: [["Eid al-Fitr", "عيد الفطر"], ["Eid al-Adha", "عيد الأضحى"]] },
};
const MAX = { titleNl: 70, titleAr: 60, speakerNl: 40, speakerAr: 40 }; // same as LIVE.MAX in state.js
const HOUR = 3600e3;
const FLYER = /^[0-9a-f]{16}\.(png|jpg|webp)$/;

const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function friday(from = new Date()) {
  const d = new Date(from);
  d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7));
  return day(d);
}
const validDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(+new Date(s + "T12:00:00")) && day(new Date(s + "T12:00:00")) === s;

function check(kind, c) {
  if (!Object.hasOwn(KINDS, kind)) throw new Error("Unknown kind of livestream");
  if (!c || typeof c !== "object") throw new Error("Invalid data");
  const out = {};
  for (const [k, max] of Object.entries(MAX)) {
    if (typeof c[k] !== "string") throw new Error(`Invalid data (${k})`);
    out[k] = c[k].trim();
    if ([...out[k]].length > max) throw new Error(`Too long: max ${max} characters (${k})`);
  }
  if (typeof c.showTitle !== "boolean") throw new Error("Invalid data (showTitle)");
  out.showTitle = c.showTitle;
  if (kind !== "jumuah") {
    if (!validDate(c.date)) throw new Error("Pick a date");
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(c.time)) throw new Error("Pick a start time");
    Object.assign(out, { date: c.date, time: c.time });
  }
  if (KINDS[kind].night) {
    out.autoTime = c.autoTime === true; // the time comes from the website
    out.night = c.night ? Number(c.night) : null;
    if (out.night !== null && !(Number.isInteger(out.night) && out.night >= 1 && out.night <= 30)) throw new Error("Night: 1 to 30");
  }
  if (KINDS[kind].flyer) {
    out.flyer = c.flyer || "";
    if (out.flyer && !FLYER.test(out.flyer)) throw new Error("Unknown flyer");
  }
  return out;
}

// file: where it is kept; speaker(): the usual speaker [own language, Arabic]; now(): the clock
function createStreams({ file, speaker, now = () => new Date() }) {
  // Read once and then kept in memory: a file that cannot be read for a moment must not blank the title on air
  let store = { saved: {} };
  try {
    const s = JSON.parse(fs.readFileSync(file, "utf8")), kept = {};
    for (const [k, c] of Object.entries(s.saved || {})) kept[k] = { ...check(k, c), date: String(c.date) };
    store = { saved: kept };
  } catch (e) { if (e.code !== "ENOENT") console.error("saved livestream unreadable, starting empty:", e.message); }

  function write(next) {
    fs.writeFileSync(file + ".tmp", JSON.stringify(next, null, 2));
    fs.renameSync(file + ".tmp", file);
    store = next;
  }

  // ---- flyers: shown in the intro, kept next to the saved livestreams, gone with the livestream they belong to ----
  const flyers = path.join(path.dirname(file), ".flyers");
  function saveFlyer(data) {
    const ext = data.length < 12 ? null : data.readUInt32BE(0) === 0x89504e47 ? "png" : data.readUInt16BE(0) === 0xffd8 ? "jpg"
      : data.toString("latin1", 0, 4) === "RIFF" && data.toString("latin1", 8, 12) === "WEBP" ? "webp" : null;
    if (!ext) throw new Error("PNG, JPG or WebP only");
    const name = crypto.createHash("sha1").update(data).digest("hex").slice(0, 16) + "." + ext;
    fs.mkdirSync(flyers, { recursive: true });
    fs.writeFileSync(path.join(flyers, name + ".tmp"), data);
    fs.renameSync(path.join(flyers, name + ".tmp"), path.join(flyers, name));
    return { flyer: name };
  }
  const flyer = (name) => (FLYER.test(name) && fs.existsSync(path.join(flyers, name)) ? path.join(flyers, name) : null);
  function tidy() { // not one that was just picked and not saved yet
    const used = new Set(Object.values(store.saved).map((c) => c.flyer));
    try { for (const f of fs.readdirSync(flyers)) if (!used.has(f) && Date.now() - fs.statSync(path.join(flyers, f)).mtimeMs > 24 * HOUR) fs.rmSync(path.join(flyers, f)); } catch { /* none yet */ }
  }

  // Belongs to one date: after that the topic is empty again, so an old title never goes on air.
  // A livestream that goes on past midnight keeps its title until 6:00.
  function content(kind) {
    const c = store.saved[kind], today = day(new Date(+now() - (kind === "jumuah" ? 0 : 6 * HOUR)));
    if (c && (kind === "jumuah" ? c.date === friday(now()) : c.date >= today)) return { kind, time: null, ...c };
    const [nl, ar] = kind === "fundraiser" ? ["", ""] : speaker();
    return { kind, date: kind === "jumuah" ? friday(now()) : day(now()), time: null, titleNl: "", titleAr: "", speakerNl: nl, speakerAr: ar, showTitle: true, ...(KINDS[kind].night && { night: null }), ...(KINDS[kind].flyer && { flyer: "" }) };
  }

  // The website changed a time: taken over, but never once the livestream has begun
  function setTime(kind, time) {
    const c = store.saved[kind];
    if (c && c.autoTime && c.time !== time && +now() < +new Date(`${c.date}T${c.time}:00`)) write({ saved: { ...store.saved, [kind]: { ...check(kind, { ...c, time }), date: c.date } } });
  }

  // Which one is on: the latest that began (from 3 hours before its start), else the first to come.
  // From an hour before the jumuah until two and a half hours after it: always the jumuah.
  function current(jumuahTime) {
    const n = now(), at = (date, time) => +new Date(`${date}T${time}:00`);
    const jumuah = at(friday(n), jumuahTime || "12:00");
    if (n > jumuah - HOUR && n < jumuah + 2.5 * HOUR) return "jumuah";
    const all = Object.keys(store.saved).filter((k) => k !== "jumuah" && content(k).date === store.saved[k].date && store.saved[k].time)
      .map((k) => [k, at(store.saved[k].date, store.saved[k].time)]);
    if (n < jumuah) all.push(["jumuah", jumuah]);
    all.sort((x, y) => x[1] - y[1]);
    const begun = all.filter(([k, start]) => k !== "jumuah" && n >= start - 3 * HOUR);
    return (begun.pop() || all[0] || ["jumuah"])[0];
  }

  return {
    content, current, setTime, saveFlyer, flyer,
    save(kind, c) { const v = check(kind, c); write({ saved: { ...store.saved, [kind]: { ...v, date: v.date || friday(now()) } } }); tidy(); return content(kind); },
  };
}

module.exports = { KINDS, MAX, createStreams, friday, day, check };
