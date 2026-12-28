// Decides which word is on the screen. Pure: no sound, no Tilawa, so it can be tested with made-up events.
//
// Several "ears" can listen at once, each with its own idea of where the imam is (see follow.js). An ear reports words;
// a word only counts when it goes on from the one before. A new place shows after a few words in a row, because a
// takbir, "sami'a Allahu liman hamidah" or a dua makes an ear jump to a wrong verse for a word or two.
// Once a place is confirmed, the words that led to it are given too, each with its own time.
// Words in a row before a place shows: fewest where the imam was, most after a silence. "Allahu akbar" is also the end of
// 29:45, and "al-hamdu lillahi rabbi l-alamin" the end of 40:65.
const NEXT = 2, FATIHA = 3, NEW = 3, AFTER_SILENCE = 6;
const HIDE = 8, HIDE_FATIHA = 5;      // seconds without a new word: ruku, sujud, talking. Pauses inside a verse are 99% under 5 s

const word = (surah, ayah, w, at) => ({ surah, ayah, word: w, at });
const fatihaDone = (p) => !!p && p.surah === 1 && p.ayah === 7 && p.word >= 8;

// length(surah, ayah): words in that ayah, or 0 when it does not exist
function createRules({ length, show, hide }) {
  let shown = null, last = null;      // on the screen now; the last place outside al-Fatiha
  let before = null, hidden = 0;      // the last word before the screen went empty, and when that was
  const runs = new Map();             // ear -> { expect, words, on }

  // Does b go on from a? An ear can miss a short word or two.
  function follows(a, b) {
    if (a.surah === b.surah && a.ayah === b.ayah) return b.word > a.word && b.word <= a.word + 3;
    const next = length(a.surah, a.ayah + 1) ? [a.surah, a.ayah + 1] : [a.surah + 1, 1];
    return b.surah === next[0] && b.ayah === next[1] && b.word <= 3 && a.word >= length(a.surah, a.ayah) - 3;
  }

  return {
    get shown() { return shown; },
    get last() { return last; },
    // expect: { surah, ayah } where this ear thinks the imam goes on, or nothing
    ear(id, expect) { runs.set(id, { expect, words: [] }); },
    drop(id) { runs.delete(id); },
    // An ear heard a word. Returns true when this ear is now the one on the screen.
    hear(id, surah, ayah, w, at) {
      const r = runs.get(id), p = word(surah, ayah, w, at), previous = r.words[r.words.length - 1];
      if (previous && previous.surah === surah && previous.ayah === ayah && previous.word === w) return false;
      if (previous && follows(previous, p)) r.words.push(p); else { r.words = [p]; r.on = false; }
      const first = r.words[0], e = r.expect, near = e && first.surah === e.surah && first.ayah >= e.ayah && first.ayah <= e.ayah + 1;
      const need = near ? (surah === 1 ? FATIHA : NEXT) : follows(shown || before || first, first) ? NEXT : shown || (before && fatihaDone(before)) ? NEW : AFTER_SILENCE;
      const goesOn = shown && r.on && r.words.length > 1;
      if (!goesOn && r.words.length < need) return false;
      for (const x of goesOn ? [p] : r.words) if (!shown || x.at > shown.at) show({ ...x, at: Math.max(x.at, hidden) });
      shown = p; r.words = r.words.slice(-1);
      if (surah !== 1) last = { surah, ayah };
      for (const x of runs.values()) x.on = x === r;
      return true;
    },
    tick(at) {
      if (!shown || at - shown.at < (fatihaDone(shown) ? HIDE_FATIHA : HIDE)) return false;
      before = shown; hidden = at; shown = null;
      for (const r of runs.values()) { r.on = false; r.words = []; }
      hide(at);
      return true;
    },
  };
}

module.exports = { createRules, fatihaDone, HIDE, HIDE_FATIHA };
