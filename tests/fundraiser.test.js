const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const { createFundraiser, amount, sheetAddress } = require("../server/fundraiser");
// a sheet with column names of its own, as in masjid.json
const OWN = {
  strict: true,
  key: "set_key",
  value: "set_value",
  none: "Geen",
  donate: {
    name: "link_cta",
    is: "donatie",
    link: "link_link",
    visible: "link_zichtbaar"
  },
  keys: {
    title: "Titel",
    goal: "Streefbedrag",
    raised: "Ingezameld",
    unassigned: "Ingezameld zonder doel",
    iban: "IBAN",
    donateUrl: "Donatielink",
    focus: "Focus op doel",
    sponsors: "Sponsors",
    sponsorTarget: "Aantal nodig",
    sponsorAmount: "Per sponsor",
    showSponsors: "Sponsors tonen",
    showActions: "Acties zichtbaar"
  },
  milestone: {
    label: "goal_label",
    target: "goal_doel",
    total: "goal_doel_totaal",
    raised: "goal_ingezameld",
    complete: "goal_behaald",
    visible: "goal_zichtbaar"
  },
  action: {
    id: "act_id",
    title: "act_titel",
    text: "act_beschrijving",
    count: "act_aantal_donaties",
    target: "act_doel_donaties",
    complete: "act_behaald",
    visible: "act_zichtbaar"
  }
};

const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), "fund-"));
const manual = (file) => createFundraiser({ config: () => ({ fundraiser: {} }), file, address: () => "" });

test("amounts in Dutch and English writing", () => {
  for (const [s, n] of [["€ 1.234,56", 1234.56], ["€ 500,-", 500], ["1.250.000", 1250000], ["1,234.50", 1234.5], ["12,5", 12.5], ["12.50", 12.5], ["", 0], ["€ -", 0], [42, 42]]) assert.equal(amount(s), n, String(s));
  assert.ok(Number.isNaN(amount("Loading...")));
});

test("manual: save, validate, add, survive a restart", async () => {
  const file = path.join(dir(), "f.json"), f = manual(file);
  assert.equal((await f.read()).raised, 0);
  let d = f.save({ title: " Our  masjid ", goal: "250.000", raised: 1000, iban: "nl00 bank 0123", donateUrl: "https://example.org/d",
    milestones: [{ label: "Roof", target: 600 }, { label: "Heating", target: 500, raised: 100 }, { label: "Floor", target: 900, raised: 200 }], focus: "Heating",
    actions: [{ title: "Tile", count: 5, target: 5 }], sponsors: { count: 3, target: 10, amount: "1.500" } });
  assert.equal(d.title, "Our masjid");
  assert.equal(d.goal, 250000);
  assert.equal(d.iban, "NL00 BANK 0123");
  assert.deepEqual(d.milestones.map((m) => [m.at, m.complete]), [[600, true], [1100, false], [2000, false]]);
  assert.equal(d.bar, 800);               // 700 free + 100 for heating; the 200 for the floor waits there
  assert.equal(d.actions[0].complete, true);

  d = f.save({ add: "50" });
  assert.equal(d.raised, 1050);
  assert.equal(d.title, "Our masjid");    // nothing else is wiped
  assert.equal(f.save({}).raised, 1050);

  const bad = [[{ goal: -1 }, /Goal/], [{ raised: "abc" }, /Raised/], [{ title: "x".repeat(81) }, /Title/], [{ donateUrl: "javascript:alert(1)" }, /Donate link/],
    [{ iban: "<b>" }, /IBAN/], [{ add: 0 }, /Amount/], [{ milestones: [{ label: "", target: 1 }] }, /Milestone 1/], [{ milestones: "x" }, /Milestones/],
    [{ milestones: [{ label: "A", target: 1 }, { label: "A", target: 1 }] }, /differ/], [{ focus: "Nope" }, /Focus/], [{ actions: [{}] }, /Action 1/], [null, /Nothing/]];
  for (const [b, message] of bad) assert.throws(() => f.save(b), message);
  assert.equal((await f.read()).raised, 1050);

  const again = await manual(file).read();
  assert.equal(again.raised, 1050);
  assert.equal(again.focus, "Heating");
  assert.equal(f.save({ milestones: [{ label: "Roof", target: 600 }] }).focus, null); // the focused one was removed
});

test("manual: a broken file keeps the last good and is set aside before a save", async () => {
  const file = path.join(dir(), "f.json"), f = manual(file);
  f.save({ raised: 10 });
  fs.writeFileSync(file, "{ broken");
  const d = await f.read();
  assert.equal(d.raised, 10);
  assert.ok(d.error);
  f.save({ add: 5 });
  assert.equal(fs.readFileSync(file + ".broken", "utf8"), "{ broken");
  assert.equal((await manual(file).read()).raised, 15);
});

// ---------- the sheet ----------
// rows shaped like the existing sheet's: settings, milestones and actions side by side; opensheet leaves empty cells out
const OLD = [
  { set_key: "Titel", set_value: "Bouw mee", goal_label: "Dak", goal_doel: "€ 100.000,00", goal_doel_totaal: "€ 100.000,00", goal_ingezameld: "€ 0,00", goal_behaald: "✔", goal_zichtbaar: "✔", act_id: "1", act_titel: "Tegel", act_beschrijving: "€ 50 per tegel", act_aantal_donaties: "12", act_doel_donaties: "100", act_zichtbaar: "✔" },
  { set_key: "Streefbedrag", set_value: "€ 700.000", goal_label: "Verwarming", goal_doel: "€ 50.000,00", goal_doel_totaal: "€ 150.000,00", goal_ingezameld: "€ 1.234,56", goal_zichtbaar: "✔", act_id: "2", act_titel: "Hidden" },
  { set_key: "Ingezameld", set_value: "€ 131.234,56", goal_label: "Hidden", goal_doel: "€ 1" },
  { set_key: "Ingezameld zonder doel", set_value: "€ 30.000" },
  { set_key: "IBAN", set_value: "NL00 BANK 0123 4567 89" },
  { set_key: "Donatielink", set_value: "https://example.org/pay" },
  { set_key: "Focus op doel", set_value: "Geen" },
  { set_key: "Sponsors", set_value: "128" },
  { set_key: "Aantal nodig", set_value: "500" },
  { set_key: "Per sponsor", set_value: "€ 1.500" },
  { set_key: "Sponsors tonen", set_value: "✔" },
  { set_key: "Acties zichtbaar", set_value: "✔" },
];
const toCsv = (rows) => {
  const head = [...new Set(rows.flatMap(Object.keys))], q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  return [head, ...rows.map((r) => head.map((h) => r[h]))].map((r) => r.map(q).join(",")).join("\r\n") + "\r\n";
};

async function fake(t) {
  const sheet = { status: 200, body: JSON.stringify(OLD), hits: 0, hang: false };
  const server = http.createServer((req, res) => { sheet.hits++; if (sheet.hang) return; res.writeHead(sheet.status); res.end(sheet.body); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  sheet.url = `http://127.0.0.1:${server.address().port}/SECRET-SHEET-ID/OUTPUT`;
  return sheet;
}
const fromSheet = (sheet, more) => createFundraiser({ config: () => ({ fundraiser: { source: "sheet", columns: OWN } }), file: path.join(dir(), "f.json"), address: () => sheet.url, poll: 0, ...more });

for (const [kind, body] of [["JSON", JSON.stringify(OLD)], ["CSV", toCsv(OLD)]]) {
  test(`sheet as ${kind}`, async (t) => {
    const sheet = await fake(t);
    sheet.body = body;
    const d = await fromSheet(sheet).read();
    assert.equal(d.error, null);
    assert.equal(d.source, "sheet");
    assert.deepEqual([d.title, d.goal, d.raised, d.iban, d.donateUrl, d.focus], ["Bouw mee", 700000, 131234.56, "NL00 BANK 0123 4567 89", "https://example.org/pay", null]);
    assert.deepEqual(d.milestones, [{ label: "Dak", target: 100000, raised: 0, at: 100000, complete: true }, { label: "Verwarming", target: 50000, raised: 1234.56, at: 150000, complete: false }]);
    assert.equal(d.bar, 31234.56);
    assert.deepEqual(d.actions, [{ id: "1", title: "Tegel", text: "€ 50 per tegel", count: 12, target: 100, complete: false }]);
    assert.deepEqual(d.sponsors, { count: 128, target: 500, amount: 1500 });
  });
}

test("own columns: X is no, link from the list, goal passed", async (t) => {
  const kv = (k, v, more) => ({ set_key: k, set_value: v, ...more });
  const goal = (label, total, done) => ({ goal_label: label, goal_doel: "€ 100.000", goal_doel_totaal: total, goal_ingezameld: "€ 0,00", goal_behaald: done, goal_zichtbaar: "✔" });
  const action = (title, count, visible) => ({ act_id: title, act_titel: title, act_aantal_donaties: count, act_doel_donaties: "100", act_behaald: "X", act_zichtbaar: visible });
  const cta = (name, visible) => ({ link_cta: name, link_link: "https://example.org/" + name, link_type: "Betaling", link_zichtbaar: visible });
  const rows = [kv("Streefbedrag", "€ 200.000", { ...goal("50%", "€ 100.000", "✔"), ...action("A", "3", "✔"), ...cta("Sponsor", "✔") }), kv("Ingezameld", "€ 201.500,00", { ...goal("100%", "€ 200.000", "X"), ...action("B", "#N/A", "✔"), ...cta("Donatie", "✔") }),
    kv("Sponsors", "0", action("C", "5", "X")), kv("Aantal nodig", "80"), kv("Per sponsor", "-€ 1"), kv("Sponsors tonen", "✔"), kv("Acties zichtbaar", "✔")];
  const server = require("node:http").createServer((q, r) => r.end(JSON.stringify(rows))); await new Promise((r) => server.listen(0, "127.0.0.1", r)); t.after(() => { server.close(); server.closeAllConnections(); });
  const d = await createFundraiser({ config: () => ({ fundraiser: { source: "sheet", columns: OWN } }), file: "none", address: () => `http://127.0.0.1:${server.address().port}/` }).read();
  assert.deepEqual([d.error, d.raised, d.donateUrl, d.sponsors], [null, 201500, "https://example.org/Donatie", null]);
  assert.deepEqual(d.milestones.map((m) => m.complete), [true, false]);
  assert.deepEqual(d.actions.map((a) => [a.title, a.complete]), [["A", false]], "hidden and unreadable ones left out");
});

test("sheet: a Google link goes through the reader, other addresses stay", async (t) => {
  const id = "x".repeat(44), link = "https://docs.google.com/spreadsheets/d/" + id;
  for (const s of [id, link, link + "/", link + "/edit", link + "/edit?gid=5#gid=5", link + "/view?usp=sharing"]) assert.equal(sheetAddress(s), `https://opensheet.elk.sh/${id}/1`);
  assert.equal(sheetAddress(id, "https://reader.example/", "My tab"), `https://reader.example/${id}/My%20tab`);
  for (const s of [link + "/export?format=csv", "https://docs.google.com/spreadsheets/d/e/2PACX-" + id + "/pub?output=csv", "https://example.org/rows.json", ""]) assert.equal(sheetAddress(s), s);

  // keys/.env goes before masjid.json; the rows come through as they are
  const seen = [], body = [{ key: "goal", value: "10", extra: "é" }, { key: "raised", value: "5" }];
  const server = http.createServer((q, r) => { seen.push(q.url); r.end(JSON.stringify(body)); }); await new Promise((r) => server.listen(0, "127.0.0.1", r)); t.after(() => { server.close(); server.closeAllConnections(); });
  const own = `http://127.0.0.1:${server.address().port}`, make = (fundraiser, env, sheet = id) => createFundraiser({ config: () => ({ fundraiser }), file: "none", address: () => sheet, reader: () => env });
  assert.deepEqual(await make({ source: "sheet", tab: "OUTPUT", reader: "http://127.0.0.1:1" }, own).rows(), body);
  assert.equal((await make({ source: "sheet", reader: own + "/r" }).read()).raised, 5);
  assert.deepEqual(seen, [`/${id}/OUTPUT`, `/r/${id}/1`]);
  await assert.rejects(make({ source: "manual" }).rows(), { code: 404 });
  await assert.rejects(make({ source: "sheet" }, own, "").rows(), { code: 404 });
  await assert.rejects(make({ source: "sheet" }, "http://127.0.0.1:1").rows(), (e) => e.code === 502 && !e.message.includes(id));
});

test("sheet: English column names, focus, unchecked boxes", async (t) => {
  const sheet = await fake(t);
  sheet.body = "key,value,milestone_label,milestone_target,milestone_visible\ngoal,\"1,000\",Roof,400,\nraised,500,Floor,600,FALSE\nfocus,roof,,,\nshow_sponsors,FALSE,,,\nsponsors,4,,,\n";
  const d = await createFundraiser({ config: () => ({ fundraiser: { source: "sheet" } }), file: "unused", address: () => sheet.url }).read();
  assert.deepEqual([d.goal, d.raised, d.focus, d.sponsors, d.milestones.length, d.milestones[0].complete], [1000, 500, "Roof", null, 1, true]);
});

test("sheet: a failure keeps the last good numbers and never shows the address", async (t) => {
  const sheet = await fake(t), f = fromSheet(sheet, { timeout: 200 }), logged = [];
  t.mock.method(console, "error", (...a) => logged.push(a.join(" ")));
  const outputs = [await f.read()];
  for (const break_ of [{ status: 500 }, { status: 200, body: "<html>sign in</html>" }, { body: "[]" }, { body: "a,b\n1,2" },
    { body: JSON.stringify([{ set_key: "Ingezameld", set_value: "Loading..." }]) }, { hang: true }]) {
    Object.assign(sheet, break_);
    const d = await f.read();
    assert.match(d.error, /^Sheet: /);
    assert.equal(d.raised, 131234.56);
    outputs.push(d);
  }
  assert.throws(() => f.save({ raised: 1 }), /sheet/);
  const closed = await fromSheet({ url: "http://127.0.0.1:1/SECRET-SHEET-ID" }).read();
  assert.equal(closed.error, "Sheet: not reachable");
  assert.equal((await fromSheet({ url: "SECRET-SHEET-ID" }).read()).error, "Sheet: no address set");
  assert.doesNotMatch(JSON.stringify([...outputs, closed, logged]), /SECRET|127\.0\.0\.1/);
});

test("sheet: asked at most once per interval, only when somebody reads", async (t) => {
  const sheet = await fake(t), f = fromSheet(sheet, { poll: 60e3 });
  assert.equal(sheet.hits, 0);
  await Promise.all([f.read(), f.read(), f.read()]);
  await f.read();
  assert.equal(sheet.hits, 1);
});
