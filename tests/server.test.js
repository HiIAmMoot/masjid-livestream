// Kinds of livestream, jumuah time and YouTube title: pure logic, no network.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createStreams } = require("../server/streams");
const { find, valid } = require("../server/jumuah-time");
const { createYoutubeTitle } = require("../server/youtube-title");
const LABELS = require("../server/labels");

const TEXT = { titleNl: "Geduld", titleAr: "الصبر", speakerNl: "A", speakerAr: "أ", showTitle: true };
function setup(t, start) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "livestream-")), clock = { now: new Date(start) };
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const make = () => createStreams({ file: path.join(dir, "c.json"), speaker: () => ["Imam", "الإمام"], now: () => clock.now });
  return { s: make(), again: make, at: (x) => { clock.now = new Date(x); } };
}

test("without anything saved it is the jumuah of the coming Friday", (t) => {
  const { s } = setup(t, "2026-12-28T10:00:00");
  assert.equal(s.current("12:45"), "jumuah");
  assert.deepEqual([s.content("jumuah").date, s.content("jumuah").titleNl, s.content("jumuah").speakerNl], ["2027-01-01", "", "Imam"]);
});

test("a lecture for Friday evening gives way to the jumuah", (t) => {
  const { s, at, again } = setup(t, "2027-01-01T09:00:00");
  s.save("lecture", { ...TEXT, date: "2027-01-01", time: "19:30" });
  assert.equal(s.current("12:45"), "jumuah", "first the jumuah");
  for (const [now, want] of [["11:30", "jumuah"], ["11:50", "jumuah"], ["12:45", "jumuah"], ["15:10", "jumuah"], ["15:20", "lecture"], ["23:30", "lecture"]]) { at(`2027-01-01T${now}:00`); assert.equal(s.current("12:45"), want, now); }
  assert.equal(again().content("lecture").titleNl, "Geduld", "survives a restart");
  at("2027-01-02T01:00:00"); assert.equal(s.content("lecture").titleNl, "Geduld", "past midnight");
  at("2027-01-02T07:00:00"); assert.equal(s.current("12:45"), "jumuah", "over: back to the jumuah");
  assert.equal(s.content("lecture").titleNl, "", "an old title never comes back");
});

test("date and time decide which one is on, not what was saved last", (t) => {
  const { s, at } = setup(t, "2027-03-08T10:00:00");
  s.save("lecture", { ...TEXT, date: "2027-03-08", time: "19:30" });
  s.save("eid", { ...TEXT, date: "2027-03-10", time: "08:30" });
  s.save("fundraiser", { ...TEXT, date: "2027-03-10", time: "19:00" });
  for (const [now, want] of [["08T10:00", "lecture"], ["08T23:00", "lecture"], ["09T10:00", "eid"], ["10T08:30", "eid"], ["10T15:00", "eid"], ["10T16:10", "fundraiser"], ["11T01:00", "fundraiser"], ["11T07:00", "jumuah"], ["12T12:45", "jumuah"], ["12T20:00", "jumuah"]]) { at(`2027-03-${now}:00`); assert.equal(s.current("12:45"), want, now); }
});

test("a lecture before Taraweeh: the operator goes to the next one", (t) => {
  const { s, at, again } = setup(t, "2027-02-10T15:00:00"), night = { ...TEXT, titleNl: "", titleAr: "", date: "2027-02-10", time: "20:15", night: 3, readingNl: "Warsh", readingAr: "ورش عن نافع" };
  s.save("lecture", { ...TEXT, date: "2027-02-10", time: "19:00" });
  s.save("taraweeh", night);
  assert.deepEqual(s.prepared().map((p) => p.kind), ["lecture", "taraweeh"]);
  for (const now of ["15:00", "17:30", "19:00", "20:15", "21:30"]) { at(`2027-02-10T${now}:00`); assert.equal(s.current("12:45"), "lecture", now); }
  s.choose("taraweeh");
  assert.equal(s.current("12:45"), "taraweeh"); assert.equal(again().current("12:45"), "taraweeh", "survives a restart");
  s.save("lecture", { ...TEXT, date: "2027-02-10", time: "19:00" }); assert.equal(s.current("12:45"), "taraweeh", "saving something else does not go back");
  s.choose("lecture"); assert.equal(s.current("12:45"), "lecture"); s.choose("taraweeh");
  assert.throws(() => s.choose("eid"), /Not prepared/); assert.throws(() => s.choose("__proto__"), /Not prepared/);
  at("2027-02-11T02:00:00"); assert.equal(s.current("12:45"), "taraweeh", "past midnight");
  at("2027-02-11T15:00:00"); assert.equal(s.current("12:45"), "jumuah", "the choice is for one evening");
  const c = s.content("taraweeh"); assert.deepEqual([c.night, c.readingNl, c.readingAr], [4, "Warsh", "ورش عن نافع"], "the next night is ready");
});

test("last week's jumuah title is gone", (t) => {
  const { s, at } = setup(t, "2026-12-30T10:00:00");
  s.save("jumuah", TEXT);
  assert.equal(s.content("jumuah").titleNl, "Geduld");
  at("2027-01-01T23:59:00"); assert.equal(s.content("jumuah").titleNl, "Geduld");
  at("2027-01-02T00:01:00"); assert.equal(s.content("jumuah").titleNl, "");
});

test("refuses what cannot be right", (t) => {
  const { s } = setup(t, "2027-01-01T09:00:00"), L = { ...TEXT, date: "2027-01-05", time: "19:30" };
  s.save("lecture", L);
  for (const [kind, c, why] of [["x", L, /kind/], ["__proto__", L, /kind/], ["lecture", { ...L, date: "2027-02-30" }, /date/i], ["lecture", { ...L, time: "25:00" }, /time/], ["lecture", { ...L, time: "" }, /time/], ["taraweeh", { ...L, night: "31" }, /Night/], ["lecture", { ...L, titleNl: "x".repeat(71) }, /Too long/]])
    assert.throws(() => s.save(kind, c), why);
});

test("flyer: only pictures, belongs to its lecture, old ones are cleaned up", (t) => {
  const { s, at, again } = setup(t, "2027-01-04T09:00:00"), L = { ...TEXT, date: "2027-01-05", time: "19:30" };
  const png = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(20)]), jpg = Buffer.concat([Buffer.from("ffd8ffe0", "hex"), Buffer.alloc(20)]);
  for (const bad of ["", "<svg onload='x'></svg>          ", "%PDF-1.7 not a picture"]) assert.throws(() => s.saveFlyer(Buffer.from(bad)), /only/);
  const { flyer } = s.saveFlyer(png), other = s.saveFlyer(jpg).flyer;
  assert.match(flyer, /\.png$/);
  s.save("lecture", { ...L, flyer });
  assert.equal(again().content("lecture").flyer, flyer, "survives a restart");
  for (const f of ["../c.json", "..%2fc.json", flyer + "/..", "x.png"]) { assert.equal(s.flyer(f), null); assert.throws(() => s.save("lecture", { ...L, flyer: f }), /flyer/); }
  assert.equal(s.save("jumuah", { ...TEXT, flyer }).flyer, undefined, "not for a jumuah");
  assert.ok(s.flyer(other), "just picked: stays");
  for (const f of [flyer, other]) fs.utimesSync(s.flyer(f), new Date(0), new Date(0));
  s.save("lecture", { ...L, flyer });
  assert.ok(s.flyer(flyer) && !s.flyer(other), "only the used one is left");
  at("2027-01-06T07:00:00"); assert.equal(s.content("lecture").flyer, "", "gone after the lecture");
});

test("jumuah time from a page, from JSON, never another prayer", () => {
  const page = '<p>Fajr <b>06:30</b></p><section id="j"><h2>Jumuah</h2><b> 12:45 uur </b></section><b>13:05</b>';
  assert.equal(find({ source: "page", after: 'id="j"', until: "</section>" }, page), "12:45");
  assert.equal(find({ source: "page", after: 'id="gone"', until: "</section>" }, page), null);
  assert.equal(find({ source: "page", after: "", until: "" }, page), null, "Fajr is not a jumuah");
  assert.equal(find({ source: "json", field: "today.jumuah" }, '{"today":{"jumuah":"13:15:00"}}'), "13:15");
  assert.equal(find({ source: "json", field: "a.b" }, "{}"), null);
  assert.ok(!valid("12:75") && !valid("") && valid("13:00"));
});

test("YouTube title per kind, never over 100", () => {
  const { youtubeTitle } = createYoutubeTitle({ labels: LABELS.nl, language: "nl" });
  const c = { ...TEXT, date: "2027-01-01" };
  assert.equal(youtubeTitle({ ...c, kind: "jumuah" }).title, "Vrijdagpreek | A | Geduld | الصبر");
  assert.equal(youtubeTitle({ ...c, kind: "taraweeh", night: 12, titleNl: "", titleAr: "" }).title, "Taraweeh | Nacht 12 | A | 1 januari 2027");
  assert.equal(youtubeTitle({ ...c, kind: "fundraiser", speakerNl: "" }).title, "Benefiet | Geduld | الصبر");
  assert.ok(youtubeTitle({ ...c, kind: "jumuah", titleNl: "woord ".repeat(12), titleAr: "كلمة ".repeat(12) }).title.length <= 100);
});

test("an own donation overlay is served exactly as it is", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "livestream-")), page = "<!doctype html><p>own é</p>\r\n";
  fs.mkdirSync(path.join(dir, "graphics/mine"), { recursive: true });
  fs.writeFileSync(path.join(dir, "graphics/mine/index.html"), page);
  fs.writeFileSync(path.join(dir, "masjid.json"), JSON.stringify({ name: "T", fundraiser: { overlay: "mine/index.html" } }));
  const port = 20000 + Math.floor(Math.random() * 20000);
  const p = require("node:child_process").spawn(process.execPath, [path.join(__dirname, "../server/server.js"), String(port)], { stdio: "ignore", env: { ...process.env, MASJID_DIR: dir, KEYS_DIR: dir, CONTENT_FILE: path.join(dir, "c.json") } });
  t.after(async () => { await new Promise((r) => { p.on("close", r); p.kill(); }); fs.rmSync(dir, { recursive: true, force: true }); });
  let r; for (let i = 0; i < 100 && !r; i++) { try { r = await fetch(`http://127.0.0.1:${port}/fundraiser.html?x=1`); } catch { await new Promise((x) => setTimeout(x, 50)); } }
  assert.ok(r.url.endsWith("/mine/index.html"));
  assert.equal(await r.text(), page);
});

test("both languages have every text", () => {
  for (const l of ["nl", "en"]) for (const [k, [own]] of Object.entries(LABELS[l])) if (!/Word$/.test(k)) assert.ok(own, `${l}.${k}`);
});
