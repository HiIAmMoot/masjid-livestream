// OBS connector against the stand-in server. Uses free ports only, never a real OBS.
const test = require("node:test");
const assert = require("node:assert/strict");
const net = require("node:net");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { createStudio, loudness } = require("../studio/index");
const { startFakeObs } = require("../studio/fake-obs");

delete process.env.OBS_URL;
delete process.env.STUDIO_NO_STREAM;

const NAMES = { intro: "intro", picture: "picture", title: "title", outro: "outro", mic: "mic", quran: "quran" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(check, ms = 3000) {
  const end = Date.now() + ms;
  while (!check()) { assert.ok(Date.now() < end, "condition not reached in time"); await sleep(20); }
}

async function setup(t, fakeOptions = {}, options = {}) {
  const fake = await startFakeObs(fakeOptions), lines = [];
  const studio = createStudio({ type: "obs", url: fake.url, inputs: NAMES, log: (s) => lines.push(s), ...options });
  t.after(async () => { studio.close(); await fake.close(); });
  return { fake, studio, lines, asked: (type) => fake.calls.filter((c) => c.type === type) };
}

test("status lists every configured name, over one shared connection", async (t) => {
  const { fake, studio, asked } = await setup(t);
  fake.state.inputs.mic.mul = 0.125;
  const [s] = await Promise.all([studio.status(), studio.status(), studio.status()]);
  assert.equal(studio.name, "OBS");
  assert.deepEqual({ ...s, inputs: undefined }, { ok: true, version: "31.0.0", streaming: false, program: "intro", overlays: [], inputs: undefined });
  assert.deepEqual(Object.keys(s.inputs).sort(), Object.values(NAMES).sort());
  assert.deepEqual(s.inputs.intro, { muted: false, volume: 100, state: "Running" });
  assert.deepEqual(s.inputs.mic, { muted: false, volume: 50, state: "Running" });
  assert.equal(s.inputs.quran.state, "Paused");
  assert.equal(asked("Identify").length, 1);
});

test("an input without sound still has an entry", async (t) => {
  const { studio } = await setup(t, {}, { inputs: { ...NAMES, title: "Camera" } });
  assert.deepEqual((await studio.status()).inputs.Camera, { muted: false, volume: 100, state: "Running" });
});

test("show picks the transition by kind, also in studio mode", async (t) => {
  for (const studioMode of [false, true]) {
    const { fake, studio, asked } = await setup(t, { studio: studioMode });
    await studio.show("picture");
    assert.deepEqual([fake.state.program, fake.state.transition, fake.state.duration], ["picture", "Vervagen", 1000]);
    await studio.show("outro", { cut: true });
    assert.deepEqual([fake.state.program, fake.state.transition], ["outro", "Snijden"]);
    assert.equal(asked("SetCurrentProgramScene").length, 2);
    await assert.rejects(studio.show("nope"), /nope/);
  }
});

test("without a fade transition the current one is used", async (t) => {
  const { fake, studio } = await setup(t);
  fake.state.transitions.splice(1, 1);
  await studio.show("picture");
  assert.deepEqual([fake.state.program, fake.state.transition], ["picture", "Veeg"]);
});

test("title is set in every scene that has it, groups included", async (t) => {
  const { fake, studio } = await setup(t);
  const { scenes, groups } = fake.state;
  await studio.overlay("title", true);
  assert.equal(scenes.picture[1].sceneItemEnabled, true);
  assert.equal(groups["Lower third"][0].sceneItemEnabled, true);
  assert.equal((await studio.status()).overlays.includes("title"), false); // intro has no title
  await studio.show("picture");
  assert.equal((await studio.status()).overlays.includes("title"), true);
  await studio.show("outro");
  assert.equal((await studio.status()).overlays.includes("title"), true);
  await studio.overlay("title", false);
  assert.equal(scenes.picture[1].sceneItemEnabled, false);
  assert.equal((await studio.status()).overlays.includes("title"), false);
});

test("sound, volume, play, pause and resume", async (t) => {
  const { fake, studio } = await setup(t);
  const { quran, mic } = fake.state.inputs;
  await studio.sound("mic", false);
  assert.equal(mic.muted, true);
  await studio.sound("mic", true);
  assert.equal(mic.muted, false);
  await studio.volume("mic", 50);
  assert.equal(mic.mul, 0.125);
  assert.equal((await studio.status()).inputs.mic.volume, 50);
  quran.muted = true;
  await studio.play("quran");
  assert.deepEqual([quran.muted, quran.media], [false, "OBS_MEDIA_STATE_PLAYING"]);
  await studio.pause("quran");
  assert.equal((await studio.status()).inputs.quran.state, "Paused");
  await studio.resume("quran");
  assert.equal((await studio.status()).inputs.quran.state, "Running");
  quran.media = "OBS_MEDIA_STATE_STOPPED";
  await studio.resume("quran");
  assert.equal(quran.media, "OBS_MEDIA_STATE_PLAYING");
});

test("fade slides in steps and returns at once", async (t) => {
  const { fake, studio, asked } = await setup(t);
  await studio.status();
  const before = Date.now();
  await studio.fade("quran", 0, 400);
  assert.ok(Date.now() - before < 100);
  await until(() => fake.state.inputs.quran.mul === 0);
  assert.ok(Date.now() - before >= 350);
  const steps = asked("SetInputVolume").map((c) => c.data.inputVolumeMul);
  assert.ok(steps.length >= 4, `only ${steps.length} steps`);
  assert.ok(steps.every((v, i) => !i || v <= steps[i - 1]));
});

test("a newer volume or fade cancels the running fade", async (t) => {
  const { fake, studio } = await setup(t);
  const { quran } = fake.state.inputs;
  await studio.fade("quran", 0, 2000);
  await sleep(200);
  await studio.volume("quran", 80);
  await sleep(200);
  assert.ok(Math.abs(quran.mul - 0.512) < 1e-9, `volume ${quran.mul}`);
  await studio.fade("quran", 0, 2000);
  await sleep(150);
  await studio.fade("quran", 100, 200);
  await sleep(500);
  assert.equal(quran.mul, 1);
});

test("a fade on a missing input is logged, not thrown", async (t) => {
  const { studio, lines } = await setup(t);
  await studio.fade("nope", 0, 200);
  await until(() => lines.some((l) => /fade nope: No source/.test(l)));
});

test("missing names are left out; actions on them fail", async (t) => {
  const { studio } = await setup(t, { missing: ["mic", "title", "outro"] });
  const s = await studio.status();
  assert.equal(s.ok, true);
  assert.deepEqual(Object.keys(s.inputs).sort(), ["intro", "picture", "quran"]);
  assert.deepEqual(await studio.level("mic"), { level: null, source: "obs-no-mic-input" });
  await assert.rejects(studio.sound("mic", true), /mic/);
  await assert.rejects(studio.overlay("title", true), /title/);
});

test("password: right one works, wrong or none is reported and never logged", async (t) => {
  const good = await setup(t, { password: "s3cret" }, { password: "s3cret" });
  assert.equal((await good.studio.status()).ok, true);
  for (const password of ["wrong-one", undefined]) {
    const bad = await setup(t, { password: "s3cret" }, { password });
    assert.deepEqual(await bad.studio.status(), { ok: false, error: "OBS password is wrong" });
    await assert.rejects(bad.studio.show("picture"), /password is wrong/);
    assert.deepEqual(await bad.studio.level("mic"), { level: null, source: "no-obs" });
    assert.ok(!bad.lines.join(" ").includes("wrong-one"));
  }
});

test("OBS going away and coming back", async (t) => {
  const { fake, studio, lines } = await setup(t);
  assert.equal((await studio.status()).ok, true);
  await fake.close();
  const started = Date.now();
  assert.deepEqual(await studio.status(), { ok: false, error: "OBS not reachable" });
  assert.ok(Date.now() - started < 2600);
  assert.deepEqual(await studio.level("mic"), { level: null, source: "no-obs" });
  await assert.rejects(studio.show("picture"), /OBS not reachable/);
  await studio.fade("mic", 0, 100);
  await until(() => lines.some((l) => /fade mic: OBS not reachable/.test(l)), 6000);
  const again = await startFakeObs({ port: fake.port });
  t.after(() => again.close());
  assert.equal((await studio.status()).ok, true);
  await studio.show("picture");
  assert.equal(again.state.program, "picture");
});

test("OBS that does not answer: status gives up after 2 s, then recovers", async (t) => {
  const { fake, studio } = await setup(t);
  await studio.status();
  fake.state.stalled = true;
  const started = Date.now();
  assert.deepEqual(await studio.status(), { ok: false, error: "OBS not responding" });
  assert.ok(Date.now() - started < 2600);
  fake.state.stalled = false;
  assert.equal((await studio.status()).ok, true);
});

test("stream starts and stops only when needed", async (t) => {
  const { fake, studio, asked } = await setup(t);
  await studio.stream(false);
  await studio.stream(true);
  await studio.stream(true);
  assert.equal(fake.state.streaming, true);
  assert.equal((await studio.status()).streaming, true);
  await studio.stream(false);
  await studio.stream(false);
  assert.equal(fake.state.streaming, false);
  assert.deepEqual([asked("StartStream").length, asked("StopStream").length], [1, 1]);
});

test("STUDIO_NO_STREAM blocks starting, not stopping", async (t) => {
  const { fake, studio, lines, asked } = await setup(t);
  process.env.STUDIO_NO_STREAM = "1";
  t.after(() => delete process.env.STUDIO_NO_STREAM);
  await studio.stream(true);
  assert.equal(fake.state.streaming, false);
  assert.equal(asked("StartStream").length, 0);
  assert.ok(lines.some((l) => /blocked/.test(l)));
  fake.state.streaming = true;
  await studio.stream(false);
  assert.equal(fake.state.streaming, false);
});

test("practice: actions are only logged, reading still happens", async (t) => {
  const { fake, studio, lines } = await setup(t, {}, { practice: true });
  await studio.show("picture");
  await studio.overlay("title", true);
  await studio.sound("mic", false);
  await studio.play("quran");
  await studio.resume("quran");
  await studio.pause("quran");
  await studio.volume("mic", 10);
  await studio.fade("mic", 0, 100);
  await studio.stream(true);
  await studio.stream(false);
  assert.equal(fake.calls.length, 0);
  assert.equal(lines.filter((l) => l.startsWith("[practice]")).length, 10);
  assert.equal(studio.practice, true);
  assert.equal((await studio.status()).ok, true);
  assert.equal((await studio.level("mic")).source, "obs-mic:mic");
});

test("level: subscribes while asked, unsubscribes after about 5 s", async (t) => {
  const { fake, studio, asked } = await setup(t);
  await studio.status();
  assert.equal(asked("Identify")[0].data.eventSubscriptions, 0);
  assert.deepEqual(await studio.level("mic"), { level: loudness(0.5), source: "obs-mic:mic" });
  await studio.level("mic");
  assert.deepEqual(asked("Reidentify").map((c) => c.data.eventSubscriptions), [65536]);
  fake.state.inputs.mic.muted = true;
  assert.deepEqual(await studio.level("mic"), { level: 0, source: "obs-mic-off" });
  await sleep(5300);
  assert.deepEqual(asked("Reidentify").map((c) => c.data.eventSubscriptions), [65536, 0]);
  fake.state.inputs.mic.muted = false;
  assert.equal((await studio.level("mic")).level, loudness(0.5));
  assert.deepEqual(asked("Reidentify").map((c) => c.data.eventSubscriptions), [65536, 0, 65536]);
});

// a client that writes frames by hand, for what Node's own WebSocket never sends
test("fake server: fragments, ping, long frames, unknown request, close", async (t) => {
  const fake = await startFakeObs();
  const socket = net.connect(fake.port, "127.0.0.1");
  t.after(async () => { socket.destroy(); await fake.close(); });
  let received = Buffer.alloc(0);
  socket.on("data", (d) => { received = Buffer.concat([received, d]); });
  const write = (first, text) => {
    const p = Buffer.from(text), n = p.length;
    const size = n < 126 ? [0x80 | n] : n < 65536 ? [0x80 | 126, n >> 8, n & 255] : [0x80 | 127, 0, 0, 0, 0, 0, (n >> 16) & 255, (n >> 8) & 255, n & 255];
    const mask = [1, 2, 3, 4];
    socket.write(Buffer.concat([Buffer.from([first, ...size, ...mask]), Buffer.from(p.map((b, i) => b ^ mask[i % 4]))]));
  };
  const seen = (text) => until(() => received.toString("latin1").includes(text));
  socket.write("GET / HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n");
  await seen("s3pPLMBiTxaQ9kYGzzhZRbK+xOo=");
  const identify = JSON.stringify({ op: 1, d: { rpcVersion: 1 } });
  write(0x01, identify.slice(0, 5));
  write(0x89, "are-you-there"); // a ping in between the fragments
  write(0x80, identify.slice(5));
  await seen("are-you-there");
  await seen("negotiatedRpcVersion");
  for (const [id, pad] of [["medium", 300], ["large", 70000]]) {
    write(0x81, JSON.stringify({ op: 6, d: { requestType: "NoSuchThing", requestId: id, requestData: { pad: "x".repeat(pad) } } }));
    await seen(id);
  }
  await seen('"code":204');
  const calls = await (await fetch(`http://127.0.0.1:${fake.port}/calls`, { headers: { Connection: "close" } })).json();
  assert.equal(calls.at(-1).data.pad.length, 70000);
  write(0x88, "\x03\xe8");
  await until(() => fake.connections === 0);
});

test("fake server from the command line, with its settings", async (t) => {
  const child = spawn(process.execPath, [path.join(__dirname, "../studio/fake-obs.js"), "0"],
    { env: { ...process.env, FAKE_PASSWORD: "pw", FAKE_MISSING: "quran, outro", FAKE_STUDIO_MODE: "1" } });
  t.after(() => child.kill());
  const url = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.stdout.once("data", (d) => resolve(String(d).match(/ws:\/\/\S+/)[0]));
  });
  const studio = createStudio({ type: "obs", url: "ws://127.0.0.1:1", password: "pw", inputs: NAMES, log: () => {} });
  studio.close();
  process.env.OBS_URL = url; // wins over `url`
  const overridden = createStudio({ type: "obs", url: "ws://127.0.0.1:1", password: "pw", inputs: NAMES, log: () => {} });
  delete process.env.OBS_URL;
  t.after(() => overridden.close());
  const s = await overridden.status();
  assert.deepEqual(Object.keys(s.inputs).sort(), ["intro", "mic", "picture", "title"]);
  const calls = await (await fetch(url.replace("ws:", "http:") + "/calls", { headers: { Connection: "close" } })).json();
  assert.ok(calls.some((c) => c.type === "GetVersion"));
});
