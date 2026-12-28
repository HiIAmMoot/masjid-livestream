// The verse bar: what is shown when, and what the page gets. No sound and no Tilawa.
const test = require("node:test");
const assert = require("node:assert/strict");
const { createRules, HIDE } = require("../quran/rules");
const { NAMES, juz } = require("../quran/places");
const { createVerse } = require("../server/verse");

const LENGTH = { "1:1": 4, "1:2": 4, "1:3": 2, "1:4": 3, "1:5": 4, "1:6": 3, "1:7": 9, "58:1": 21, "58:2": 25, "3:102": 11, "3:105": 13, "48:27": 28, "48:29": 54 };
function setup() {
  const out = [], rules = createRules({ length: (s, a) => LENGTH[s + ":" + a] || 0, show: (p) => out.push(`${p.surah}:${p.ayah}:${p.word}`), hide: () => out.push("-") });
  // words from..to of an ayah, half a second each
  let at = 0;
  const say = (ear, s, a, from, to = from) => { for (let w = from; w <= to; w++) { at += 0.5; rules.hear(ear, s, a, w, at); } };
  const quiet = (seconds) => { for (let i = 0; i < seconds; i++) { at++; rules.tick(at); } };
  rules.ear("free");
  return { out, rules, say, quiet, take: () => out.splice(0) };
}

test("follows word by word, and into the next ayah", () => {
  const { say, take } = setup();
  say("free", 58, 1, 1, 5); assert.deepEqual(take(), [], "not sure yet");
  say("free", 58, 1, 6); assert.deepEqual(take(), ["58:1:1", "58:1:2", "58:1:3", "58:1:4", "58:1:5", "58:1:6"]);
  say("free", 58, 1, 8); assert.deepEqual(take(), ["58:1:8"], "a missed word is no jump");
  say("free", 58, 1, 9, 21); take();
  say("free", 58, 2, 1); assert.deepEqual(take(), ["58:2:1"]);
});

test("a word or two somewhere else is not a jump", () => {
  const { say, take } = setup();
  say("free", 48, 29, 1, 20); take();
  say("free", 48, 27, 4, 5); assert.deepEqual(take(), []);
  say("free", 48, 29, 21, 24); assert.deepEqual(take(), ["48:29:21", "48:29:22", "48:29:23", "48:29:24"]);
  say("free", 3, 102, 1, 3); assert.deepEqual(take(), ["3:102:1", "3:102:2", "3:102:3"], "a real one is");
});

test("the bar goes away in the ruku and comes back quickly where the imam was", () => {
  const { say, take, quiet, rules } = setup();
  say("free", 58, 1, 1, 10); take();
  quiet(HIDE - 1); assert.deepEqual(take(), []);
  quiet(2); assert.deepEqual(take(), ["-"]);
  say("free", 48, 27, 1, 3); assert.deepEqual(take(), [], "a dua is not enough");
  say("free", 58, 1, 11); assert.deepEqual(take(), []); say("free", 58, 1, 12); assert.deepEqual(take(), ["58:1:11", "58:1:12"]);
  assert.deepEqual(rules.last, { surah: 58, ayah: 1 });
});

test("after al-Fatiha the ear that knows where the imam was goes first", () => {
  const { say, take, quiet, rules } = setup();
  say("free", 58, 1, 1, 21); quiet(HIDE + 1);
  rules.ear("fatiha", { surah: 1, ayah: 1 }); say("fatiha", 1, 1, 1, 4); say("fatiha", 1, 2, 1, 4); take();
  assert.deepEqual(rules.last, { surah: 58, ayah: 1 }, "al-Fatiha does not count as the place");
  rules.ear("expect", rules.last); say("expect", 58, 2, 1, 2); assert.deepEqual(take(), ["58:2:1", "58:2:2"]);
  say("fatiha", 48, 27, 1, 2); assert.deepEqual(take(), []);
});

test("surahs and juz", () => {
  assert.equal(NAMES.length, 114); assert.ok(NAMES.every((n) => n.length === 2 && n[0] && n[1]));
  assert.deepEqual([juz(1, 1), juz(2, 141), juz(2, 142), juz(17, 1), juz(58, 1), juz(114, 6)], [1, 1, 2, 15, 28, 30]);
});

test("what the page gets", () => {
  let now = 1e6; const got = [], page = { write: (s) => got.push(JSON.parse(s.slice(6))) }, v = createVerse({ wait: () => 2.25, now: () => now });
  v.listen(page); assert.deepEqual(got.pop(), { hide: true, at: 0, place: null, wait: 2.25 });
  v.hear({ surah: 58, ayah: 2, word: 1, words: ["a", "b"], at: now - 400 });
  assert.deepEqual(got.pop(), { surah: 58, ayah: 2, word: 1, words: ["a", "b"], at: now - 400, place: { surah: 58, ayah: 2, name: NAMES[57], juz: 28 }, wait: 2.25 });
  v.hear({ surah: 1, ayah: 2, word: 1, words: ["a"], at: now }); assert.equal(got.pop().place.surah, 58, "surah and juz stay during al-Fatiha");
  assert.ok(v.status().listening); now += 20e3; assert.ok(!v.status().listening);
  for (const bad of [{}, { hide: true }, { surah: 115, ayah: 1, word: 1, words: ["a"], at: now }, { surah: 1, ayah: 1, word: 2, words: ["a"], at: now }, { surah: 1, ayah: 1, word: 1, words: [1], at: now }, { hide: true, at: now + 1e6 }]) assert.throws(() => v.hear(bad), /Invalid/);
  now += 7 * 3600e3; v.leave(page); v.listen(page); assert.equal(got.pop().place, null, "not the place of yesterday");
});
