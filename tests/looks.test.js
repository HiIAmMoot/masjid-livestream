// The Looks page's side of the server: reading, saving and images, on a temporary masjid folder.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const PORT = 8792, URL_ = `http://127.0.0.1:${PORT}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "looks-test-"));
const DIR = path.join(tmp, "masjid");
const saved = () => JSON.parse(fs.readFileSync(path.join(DIR, "masjid.json"), "utf8"));
let server;

before(async () => {
  server = spawn(process.execPath, [path.join(__dirname, "..", "server", "server.js"), String(PORT)],
    { env: { ...process.env, MASJID_DIR: DIR, CONTENT_FILE: path.join(tmp, "content.json") }, stdio: ["ignore", "pipe", "inherit"] });
  // only our own server counts as started: another one on this port would be the wrong masjid folder
  await new Promise((resolve, reject) => { server.stdout.once("data", resolve); server.once("exit", (c) => reject(new Error("server stopped: " + c))); });
});
after(() => { server.kill(); fs.rmSync(tmp, { recursive: true, force: true }); });

const looks = async () => (await fetch(URL_ + "/api/looks")).json();
async function post(url, type, body, origin) {
  const r = await fetch(URL_ + url, { method: "POST", headers: { "content-type": type, ...(origin && { origin }) }, body });
  return { status: r.status, body: await r.json() };
}
const save = (b, origin) => post("/api/looks", "application/json", JSON.stringify(b), origin);
const upload = (name, data, type = "image/png", origin) => post("/api/looks/image?name=" + name, type, data, origin);

test("without a masjid folder the example is used", async () => {
  const m = await looks();
  assert.equal(m.name, "Example Masjid");
  assert.equal(m.standard.soon[0], "Starting shortly");
  for (const name of ["logo", "emblem", "pattern", "thumbnail"]) {
    const r = await fetch(`${URL_}/assets/${name}`);
    assert.equal(r.status, 200, name);
    assert.equal(r.headers.get("content-type"), "image/svg+xml");
  }
  assert.ok(!fs.existsSync(path.join(DIR, "masjid.json")));
});

test("saving keeps the rest of masjid.json and only changed texts", async () => {
  const before_ = await looks();
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(path.join(DIR, "masjid.json"), JSON.stringify({ name: "Test", language: "en", speakers: [["A", "ب"]], studio: { type: "obs" }, custom: 1 }));
  const labels = { ...before_.labels, soon: ["In a moment", before_.labels.soon[1]] };
  const r = await save({ looks: { colors: { main: "#123456" } }, labels, links: { website: "https://example.org" } });
  assert.equal(r.status, 200);
  assert.notEqual(r.body.version, before_.version);
  const f = saved();
  assert.deepEqual(Object.keys(f.labels), ["soon"]);
  assert.equal(f.looks.colors.main, "#123456");
  assert.deepEqual([f.name, f.custom, f.studio, f.speakers], ["Test", 1, { type: "obs" }, [["A", "ب"]]]);
  assert.match(await (await fetch(URL_ + "/theme.css")).text(), /--main: #123456;/);
});

test("refuses a wrong colour, CSS in a font and a javascript: link", async () => {
  const before_ = fs.readFileSync(path.join(DIR, "masjid.json"), "utf8");
  for (const b of [{ looks: { colors: { main: "red" } } }, { looks: { fonts: { text: 'Arial"; } body { display: none' } } }, { links: { website: "javascript:alert(1)" } }]) {
    const r = await save(b);
    assert.equal(r.status, 400, JSON.stringify(b));
    assert.ok(r.body.error);
  }
  assert.equal((await save({ name: "x" }, "http://evil.example")).status, 403);
  assert.equal(fs.readFileSync(path.join(DIR, "masjid.json"), "utf8"), before_);
});

test("images: accepted kinds, the old one is kept, html and other origins refused", async () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1]);
  const webp = Buffer.from("RIFF\x10\0\0\0WEBPVP8 ", "latin1");
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 20"/>');
  let version = (await looks()).version;
  for (const [data, type, ext] of [[png, "image/png", "png"], [jpg, "image/jpeg", "jpg"], [webp, "image/webp", "webp"], [svg, "image/svg+xml", "svg"]]) {
    const r = await upload("logo", data, type);
    assert.equal(r.status, 200, ext);
    assert.notEqual(r.body.version, version, ext);
    version = r.body.version;
    assert.ok(fs.existsSync(path.join(DIR, "assets", "logo." + ext)));
  }
  assert.deepEqual(fs.readdirSync(path.join(DIR, "assets")).sort(), ["logo.svg", "previous"]);
  assert.equal(fs.readdirSync(path.join(DIR, "assets", "previous")).length, 3);
  assert.equal((await upload("logo", Buffer.from("<!DOCTYPE html><svg></svg>"))).status, 400);
  assert.equal((await upload("logo", Buffer.from("<html></html>"), "text/html")).status, 415);
  assert.equal((await upload("logo", png, "image/png", "http://evil.example")).status, 403);
  assert.equal((await upload("pattern", jpg, "image/jpeg")).status, 400);
  assert.equal((await looks()).version, version);
});
