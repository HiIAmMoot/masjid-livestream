// Follows the recitation with Tilawa (github.com/yazinsai/tilawa), on this PC. It only follows: mistakes are never looked at.
//
// Ears: a free one that searches the whole Quran, plus one that expects a place, because an ear that knows where to
// look finds it within a second instead of three to ten:
//   - after al-Fatiha: where the imam stopped in the rak'ah before
//   - after a silence: al-Fatiha
// The first ear that is sure takes over, the others stop. A wrong expectation does no harm: such an ear searches on by itself.
const fs = require("fs");
const path = require("path");
const { createRules, fatihaDone } = require("./rules");

const RATE = 16000;
const LATE = 0.45;                    // seconds between the start of a word and Tilawa naming it (measured: 0.3 to 0.7)

async function createFollower({ show, hide, log = () => {}, cache = path.join(__dirname, ".models") }) {
  const { createTilawa } = await import("@tilawa/core/node");
  const { loadReferenceIndex } = await import("@tilawa/core");
  const reference = loadReferenceIndex(JSON.parse(fs.readFileSync(require.resolve("@tilawa/core/assets/ref-v6-45.json"), "utf8")));
  const text = new Map();
  reference.words.forEach((w, i) => { const k = `${w.surah}:${w.ayah}`; if (!text.has(k)) text.set(k, []); text.get(k).push(reference.wordText[i]); });
  const ayah = (s, a) => text.get(`${s}:${a}`) || [];
  const tilawa = await createTilawa({ telemetry: false, cacheDir: cache });

  let heard = 0, seq = 0;             // samples so far
  const ears = new Map();
  const rules = createRules({ length: (s, a) => ayah(s, a).length, hide, show: (p) => show({ ...p, words: ayah(p.surah, p.ayah) }) });
  function listen(expect) {
    const id = ++seq, from = heard / RATE;
    const session = expect ? tilawa.startMemorization({ from: expect, to: expect.surah === 1 ? { surah: 1, ayah: 7 } : { surah: Math.min(114, expect.surah + 1), ayah: 1 } }) : tilawa.startFreeRecitation();
    ears.set(id, session); rules.ear(id, expect);
    session.subscribe((e) => {
      const w = e.type === "position" && e.state === "locked" && e.observed[0] && e.observed[0].word;
      if (!w || !ears.has(id)) return;
      if (rules.hear(id, w.surah, w.ayah, w.word, from + e.timeMs / 1000 - LATE)) for (const other of [...ears.keys()]) if (other !== id) stop(other);
    });
    return id;
  }
  function stop(id) { const s = ears.get(id); ears.delete(id); rules.drop(id); setImmediate(() => s.dispose()); }
  listen();

  let after = null;                   // the end of al-Fatiha, dealt with once
  return {
    // Float32, 16 kHz mono, in order; wait for it before giving the next
    async hear(samples) {
      heard += samples.length;
      for (const [id, s] of [...ears]) if (ears.has(id)) await s.pushAudio(samples, RATE);
      const now = heard / RATE, p = rules.shown;
      if (fatihaDone(p)) {
        // the last long vowel first, then start afresh: an ear that is still in al-Fatiha holds on to it
        if (after !== p.at && now - p.at > 1.9) { after = p.at; for (const id of [...ears.keys()]) stop(id); listen(); if (rules.last) listen(rules.last); }
      }
      if (rules.tick(now) && !fatihaDone(p)) {
        for (const id of [...ears.keys()].slice(0, -1)) stop(id);
        listen({ surah: 1, ayah: 1 });
      }
    },
    get now() { return heard / RATE; },
    ears: () => ears.size,
    close: () => tilawa.dispose(),
  };
}

module.exports = { createFollower, RATE };
