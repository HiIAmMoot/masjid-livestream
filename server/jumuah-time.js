// The jumuah time, from the place masjid.json names:
//   { "source": "page", "url": "https://…", "after": "text just before the time", "until": "</section>" }   the first time after that text
//   { "source": "json", "url": "https://…", "field": "today.jumuah" }
//   { "source": "fixed", "time": "13:15" }
// The last known time survives a restart (.cache/), and is used when the website does not answer.
const fs = require("fs");
const path = require("path");
const CACHE = process.env.JUMUAH_CACHE || path.join(__dirname, "..", ".cache", "jumuah.json");

// jumuah is always around midday; anything else is a mistake (e.g. the Fajr time)
function valid(t) {
  const m = /^(\d\d):(\d\d)$/.exec(t || "");
  return !!m && +m[2] < 60 && +m[1] * 60 + +m[2] >= 11 * 60 && +m[1] * 60 + +m[2] <= 15 * 60;
}
const tidy = (t) => String(t || "").trim().replace(".", ":").padStart(5, "0");

function find(source, body) {
  let t;
  if (source.source === "json") t = tidy(String(source.field || "").split(".").reduce((o, k) => (o == null ? o : o[k]), JSON.parse(body))).slice(0, 5);
  else {
    // only look between the two texts, never past the end (the next part of the page has the other prayer times)
    const i = body.indexOf(source.after || "");
    if (i < 0) return null;
    const end = source.until ? body.indexOf(source.until, i) : -1;
    const m = body.slice(i, end < 0 ? i + 4000 : end).match(/>\s*([0-2]?\d[:.][0-5]\d)(?:\s*[a-z]{1,4})?\s*</i);
    t = m && tidy(m[1]);
  }
  return valid(t) ? t : null;
}

// Cached 10 minutes after success, 60 seconds after a failure; one request at a time; at most 8 s per request
function createJumuahTime(getSource) {
  let known = { time: null, at: 0, source: null, error: null }, busy = null, key = "";
  function restore() {
    known = { time: null, at: 0, source: null, error: null };
    try {
      const c = JSON.parse(fs.readFileSync(CACHE, "utf8"));
      if (c.key === key && valid(c.time)) known = { time: c.time, at: 0, source: `last known (${c.savedAt})`, error: null };
    } catch { /* nothing kept yet */ }
  }
  return async function jumuahTime() {
    const s = getSource() || {}, k = JSON.stringify(s);
    if (k !== key) { key = k; restore(); }                                      // another masjid or another website
    if (!s.source || s.source === "fixed") return valid(s.time) ? { time: s.time, source: "masjid.json", error: null } : { time: null, source: null, error: "No jumuah time in masjid.json" };
    if (known.at && Date.now() - known.at < (known.error ? 60e3 : 600e3)) return known;
    if (busy) return busy;
    return (busy = (async () => {
      try {
        const r = await fetch(s.url, { headers: { "user-agent": "jumuah-stream" }, signal: AbortSignal.timeout(8e3) });
        if (!r.ok) throw new Error("website returned " + r.status);
        const t = find(s, await r.text());
        if (!t) throw new Error("jumuah time not found on the website");
        known = { time: t, at: Date.now(), source: new URL(s.url).hostname.replace(/^www\./, ""), error: null };
        try { fs.mkdirSync(path.dirname(CACHE), { recursive: true }); fs.writeFileSync(CACHE, JSON.stringify({ key, time: t, savedAt: new Date().toISOString() })); } catch { /* optional */ }
      } catch (e) { known = { ...known, at: Date.now(), error: String(e.message || e) }; }
      finally { busy = null; }
      return known;
    })());
  };
}

module.exports = { createJumuahTime, find, valid };
