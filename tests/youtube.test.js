// The server with a fake YouTube: a title goes there only as shown, and nothing else of the video changes.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const freePort = () => new Promise((r) => { const s = http.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => r(port)); }); });

test("YouTube title from the dashboard", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "livestream-")), writes = [];
  const video = { id: "v1", snippet: { title: "Planned", description: "Old text", tags: ["a"], categoryId: "29" } };
  const fake = http.createServer((q, r) => {
    let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => {
      const u = new URL(q.url, "http://x"), answer = (x) => { r.setHeader("content-type", "application/json"); r.end(JSON.stringify(x)); };
      if (u.pathname.endsWith("/liveBroadcasts")) return answer({ items: u.searchParams.get("broadcastStatus") === "upcoming" ? [{ id: "v1", snippet: { title: video.snippet.title, scheduledStartTime: "2030-01-01T10:00:00Z" }, status: { lifeCycleStatus: "ready" } }] : [] });
      if (q.method === "PUT" || q.method === "POST") { const x = JSON.parse(b); writes.push(x); Object.assign(video.snippet, x.snippet); return answer(video); }
      answer({ items: [video] });
    });
  });
  await new Promise((r) => fake.listen(0, "127.0.0.1", r));
  fs.writeFileSync(path.join(dir, "masjid.json"), JSON.stringify({ name: "T", language: "nl", jumuah: { source: "fixed", time: "13:00" }, speakers: [["Imam", "الإمام"]] }));
  const port = await freePort(), p = spawn(process.execPath, [path.join(__dirname, "../server/server.js"), String(port)], { stdio: "inherit",
    env: { ...process.env, MASJID_DIR: dir, KEYS_DIR: dir, CONTENT_FILE: path.join(dir, "c.json"), YT_API_BASE: `http://127.0.0.1:${fake.address().port}/youtube/v3` } });
  t.after(async () => { fake.close(); fake.closeAllConnections(); await new Promise((r) => { p.on("close", r); p.kill(); }); fs.rmSync(dir, { recursive: true, force: true }); });
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) { try { await fetch(url + "/api/state"); break; } catch { await new Promise((r) => setTimeout(r, 50)); } }
  const post = async (u, b, headers = {}) => { const r = await fetch(url + u, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; };

  await post("/api/content", { kind: "lecture", titleNl: "Geduld", titleAr: "الصبر", speakerNl: "Imam", speakerAr: "الإمام", showTitle: true, date: "2099-01-02", time: "19:30" });
  const yt = await (await fetch(url + "/api/youtube?kind=lecture")).json();
  assert.equal(yt.newTitle, "Lezing | Imam | Geduld | الصبر");
  assert.match((await (await fetch(url + "/api/youtube")).json()).newTitle, /^Vrijdagpreek/, "without a kind: the current one");

  const b = { kind: "lecture", id: "v1", title: yt.newTitle, currentTitle: "Planned" };
  assert.equal((await post("/api/youtube", { ...b, title: "Something else" })).status, 409);
  assert.equal((await post("/api/youtube", { ...b, currentTitle: "Changed" })).status, 409);
  assert.equal((await post("/api/youtube", { ...b, id: "other" })).status, 404);
  assert.equal((await post("/api/youtube", b, { origin: "http://evil.example" })).status, 403);
  assert.equal(writes.length, 0);
  assert.equal((await post("/api/youtube", b)).title, yt.newTitle);
  assert.deepEqual(writes, [{ id: "v1", snippet: { title: yt.newTitle, description: "Old text", tags: ["a"], categoryId: "29", defaultAudioLanguage: "ar" } }]);
});
