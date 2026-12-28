// The Isha time for Taraweeh: from a table or JSON, per day, with a local web server as the website.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { find } = require("../server/isha-time");
const { createStreams, day } = require("../server/streams");

const row = (n, d, isha) => `<tr class="x"><th scope="row"><span>${n}</span><span>do<!-- --> <!-- -->${d}</span></th><td>donderdag<!-- --> ${d}</td><td>05:59</td><td>19:01</td><td class="b">${isha}</td></tr>`;
const page = (rows) => `<p>Isha 18:00 today</p><table><thead><tr><th>Hijri</th><th>Datum</th><th>Fadjr</th><th>Maghreb</th><th><span>العشاء</span> &#x27;Ishaa</th></tr></thead><tbody>${rows}</tbody></table>`;
const S = { source: "table", column: "ishaa" };

test("the row of the day, the column of Isha", () => {
  const p = page(row(1, "28 feb", "19:40") + row(2, "1 mrt", "19:42") + row(12, "11 mrt", "20:01"));
  for (const [d, want] of [["2027-02-28", "19:40"], ["2027-03-01", "19:42"], ["2027-03-11", "20:01"], ["2027-03-02", null], ["2027-02-01", null], ["2027-02-08", null]]) assert.equal(find(S, p, d, "nl"), want, d);
  assert.equal(find({ ...S, column: "Fadjr" }, p, "2027-03-01", "nl"), null, "morning: not Isha");
  assert.equal(find({ ...S, column: "gone" }, p, "2027-03-01", "nl"), null);
  assert.equal(find(S, p + page(row(1, "1 mrt", "20:15")), "2027-03-01", "nl"), null, "two times for one day");
  for (const d of ["2027-03-01", "01-03-2027", "1 maart", "1 mrt."]) assert.equal(find(S, page(row(1, d, "19:42")), "2027-03-01", "nl"), "19:42", d);
  const json = { source: "json", field: "days.{date}.isha" };
  assert.equal(find(json, '{"days":{"2027-03-01":{"isha":"19:42:00"}}}', "2027-03-01"), "19:42");
  assert.equal(find(json, "{}", "2027-03-01"), null);
});

test("a changed time is taken over, not once it has begun and not over a typed time", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "livestream-")), clock = { now: new Date("2027-02-10T12:00:00") };
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const s = createStreams({ file: path.join(dir, "c.json"), speaker: () => ["", ""], now: () => clock.now });
  const c = { titleNl: "", titleAr: "", speakerNl: "", speakerAr: "", showTitle: true, date: "2027-02-10", time: "19:10", night: 3 };
  s.save("taraweeh", { ...c, autoTime: true }); s.setTime("taraweeh", "19:12");
  assert.equal(s.content("taraweeh").time, "19:12");
  clock.now = new Date("2027-02-10T19:30:00"); s.setTime("taraweeh", "20:30");
  assert.equal(s.content("taraweeh").time, "19:12");
  clock.now = new Date("2027-02-10T12:00:00"); s.save("taraweeh", c); s.setTime("taraweeh", "20:30");
  assert.equal(s.content("taraweeh").time, "19:10");
});

test("Taraweeh with the time from the website, and typed when the website does not have it", async (t) => {
  const plus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; }, text = (d) => `${d.getDate()} ${new Intl.DateTimeFormat("nl", { month: "short" }).format(d)}`;
  let up = true;
  const site = http.createServer((q, r) => { r.writeHead(up ? 200 : 500); r.end(page(row(1, text(plus(1)), "19:42"))); });
  await new Promise((r) => site.listen(0, "127.0.0.1", r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "livestream-")), port = 20000 + Math.floor(Math.random() * 20000), B = `http://127.0.0.1:${port}`;
  fs.writeFileSync(path.join(dir, "masjid.json"), JSON.stringify({ name: "T", language: "nl", jumuah: { source: "fixed", time: "13:00" }, taraweeh: { ...S, url: `http://127.0.0.1:${site.address().port}/` } }));
  const start = () => require("node:child_process").spawn(process.execPath, [path.join(__dirname, "../server/server.js"), String(port)], { stdio: "ignore", env: { ...process.env, MASJID_DIR: dir, KEYS_DIR: dir, CONTENT_FILE: path.join(dir, "c.json") } });
  const stop = (p) => new Promise((r) => { p.on("close", r); p.kill(); });
  let p = start();
  t.after(async () => { await stop(p); site.closeAllConnections(); site.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const get = async (u) => { for (let i = 0; ; i++) try { return await (await fetch(B + u)).json(); } catch (e) { if (i > 100) throw e; await new Promise((x) => setTimeout(x, 50)); } };
  const save = async (c) => { const r = await fetch(B + "/api/content", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "taraweeh", titleNl: "", titleAr: "", speakerNl: "", speakerAr: "", showTitle: true, night: 3, ...c }) }); return [r.status, await r.json()]; };
  const s = await get("/api/state?kind=taraweeh");
  assert.deepEqual([s.ishaFromWebsite, s.autoTime, s.time], [true, true, null], "today is not in the table");
  assert.equal((await get("/api/isha?date=" + day(plus(1)))).time, "19:42");
  assert.match((await get("/api/isha?date=x")).error, /date/);
  assert.match((await save({ date: day(plus(2)), time: "", autoTime: true }))[1].error, /type the time in/);
  assert.equal((await save({ date: day(plus(2)), time: "20:00", autoTime: false }))[1].time, "20:00");
  assert.equal((await save({ date: day(plus(1)), time: "", autoTime: true }))[1].time, "19:42");
  up = false; await stop(p); p = start();
  assert.equal((await get("/api/state?kind=taraweeh")).time, "19:42", "website down after a restart: the saved time");
  assert.equal((await save({ date: day(plus(1)), time: "", autoTime: true }))[1].time, "19:42");
});
