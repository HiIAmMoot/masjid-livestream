// The word the imam recites now, from quran/listen.js to the verse bar (verses.html).
// A word has the time at which it was said. The page shows it that long after, as the stream is delayed, so viewers see it as they hear it.
const { place } = require("../quran/places");

const EVENING = 6 * 3600e3;

// wait(): seconds between the masjid and the picture that leaves the studio
function createVerse({ wait, now = Date.now }) {
  const pages = new Set();
  let last = null, where = null, alive = 0;   // last message; the place outside al-Fatiha and when; last sign of life
  const send = (res, m) => res.write(`data: ${JSON.stringify(m)}\n\n`);
  const whole = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
  const kept = () => (where && now() - where.at < EVENING ? where.place : null);

  return {
    // { alive: true }, { hide: true, at } or { surah, ayah, word, words, at }; at = clock time in milliseconds
    hear(b) {
      alive = now();
      if (b.alive === true) return { ok: true };
      if (!Number.isFinite(b.at) || Math.abs(b.at - now()) > 60e3) throw new Error("Invalid data (at)");
      if (b.hide === true) last = { hide: true, at: b.at };
      else {
        if (!whole(b.surah, 114) || !whole(b.ayah, 286) || !Array.isArray(b.words) || b.words.length > 130 || !whole(b.word, b.words.length)
          || b.words.some((w) => typeof w !== "string" || w.length > 60)) throw new Error("Invalid data (word)");
        if (b.surah !== 1) where = { place: place(b.surah, b.ayah), at: now() };
        last = { surah: b.surah, ayah: b.ayah, word: b.word, words: b.words, at: b.at };
      }
      for (const res of pages) send(res, { ...last, place: kept(), wait: wait() });
      return { ok: true };
    },
    listen(res) { pages.add(res); send(res, { ...(last || { hide: true, at: 0 }), place: kept(), wait: wait() }); },
    leave(res) { pages.delete(res); },
    status: () => ({ listening: now() - alive < 15e3, place: last && !last.hide ? { ...place(last.surah, last.ayah) } : null }),
  };
}

module.exports = { createVerse };
