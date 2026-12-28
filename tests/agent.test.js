// Whole livestreams at high speed, on a fake vMix and a fake OBS. Nothing real is touched and nothing is streamed.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { startFakeObs } = require("../studio/fake-obs");

const ROOT = path.join(__dirname, "..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((r) => { const s = http.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => r(port)); }); });
const json = async (url) => (await fetch(url)).json();
async function until(check, what, ms = 25e3) {
  const end = Date.now() + ms;
  for (;;) { const v = await check(); if (v) return v; assert.ok(Date.now() < end, "not reached: " + what); await sleep(50); }
}
function program(t, args, env) {
  const p = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, ...env }, stdio: ["ignore", "ignore", "inherit"] });
  t.after(() => new Promise((r) => { if (p.exitCode !== null) return r(); p.on("close", r); p.kill(); }));
  return p;
}

const KINDS = { jumuah: { name: "Jumuah" }, lecture: { name: "Lecture" }, taraweeh: { name: "Taraweeh" }, fundraiser: { name: "Fundraiser" } };
const FRIDAY = { kind: "jumuah", date: "2027-01-01", time: "12:45" };

// studio: "vmix" or "obs"; live: what the graphics server says is on
async function setup(t, { studio = "vmix", live = FRIDAY, clock, speed = 60, automatic = [], missing = "", delay, next, cameras }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "livestream-")), names = studio === "obs" ? { verses: "verses", intro: "intro", picture: "picture", title: "title", outro: "outro", mic: "mic", quran: "quran" } : {};
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, "masjid.json"), JSON.stringify({ name: "Test", language: "en", studio: { type: studio, inputs: names, cameras: cameras || [studio === "obs" ? "Camera" : "CAMERA"] }, delay, jumuah: { source: "fixed", time: "12:45" } }));
  const posts = [];
  const graphics = http.createServer(async (q, r) => {
    if (q.method === "POST") { let b = ""; for await (const d of q) b += d; posts.push([q.url, JSON.parse(b)]); if (q.url === "/api/on" && posts.at(-1)[1].kind) live = { ...live, ...next }; }
    r.end(JSON.stringify({ ...live, kinds: KINDS, times: { jumuah: "12:45" }, timesSource: "test" }));
  });
  await new Promise((r) => graphics.listen(0, "127.0.0.1", r));
  t.after(() => { graphics.close(); graphics.closeAllConnections(); });
  const port = await freePort(), env = { AGENT_PORT: port, GRAPHICS_URL: `http://127.0.0.1:${graphics.address().port}`, MASJID_DIR: dir, KEYS_DIR: dir, AGENT_LOGS: path.join(dir, "logs"),
    AGENT_STATE: path.join(dir, "state.json"), AGENT_CLOCK: clock, AGENT_SPEED: speed };
  let calls, obs;
  if (studio === "obs") {
    obs = await startFakeObs(); t.after(() => obs.close());
    env.OBS_URL = obs.url;
    calls = async () => obs.calls.filter((c) => !/^(Get|Identify|Reidentify)/.test(c.type)).map(({ type, data }) =>
      type === "SetCurrentProgramScene" ? "show " + data.sceneName : type === "SetInputMute" ? `sound ${data.inputName} ${data.inputMuted ? "off" : "on"}`
        : type === "TriggerMediaInputAction" ? "play " + data.inputName : /Stream$/.test(type) ? (type === "StartStream" ? "stream on" : "stream off") : type);
  } else {
    const v = await freePort();
    program(t, ["studio/fake-vmix.js", String(v)], { FAKE_MISSING: missing });
    env.VMIX_API = `http://127.0.0.1:${v}/api`;
    calls = async () => (await json(`http://127.0.0.1:${v}/calls`)).map(({ fn, input }) => ({ Merge: "show ", CutDirect: "show ", AudioOn: "sound on ", AudioOff: "sound off ", Play: "play " })[fn] ? ({ Merge: "show", CutDirect: "show", Play: "play" }[fn]
      ? `${{ Merge: "show", CutDirect: "show", Play: "play" }[fn]} ${input}` : `sound ${input} ${fn === "AudioOn" ? "on" : "off"}`) : fn === "StartStreaming" ? "stream on" : fn === "StopStreaming" ? "stream off" : fn);
    await until(() => json(`http://127.0.0.1:${v}/calls`).catch(() => null), "fake vMix");
  }
  fs.writeFileSync(env.AGENT_STATE, JSON.stringify({ automatic: Object.fromEntries(automatic.map((k) => [k, true])) }));
  program(t, ["agent/agent.js"], env);
  const url = `http://127.0.0.1:${port}`, status = () => json(url + "/api/status").catch(() => null);
  await until(async () => { const s = await status(); return s && s.studio.ok; }, "agent and studio");
  const press = async (action, extra) => (await fetch(url + "/api/do", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, ...extra }) })).json();
  const step = (id, want) => until(async () => { const s = (await status()).steps.find((x) => x.id === id); return s && s.status === want && s; }, `${id} ${want}`);
  return { status, press, step, calls, posts, raw: async () => (studio === "obs" ? obs : await json(env.VMIX_API.replace("/api", "/calls"))) };
}
// in this order, other calls may be in between
function inOrder(calls, wanted) {
  let i = 0;
  for (const c of calls) if (c === wanted[i]) i++;
  assert.equal(i, wanted.length, `missing "${wanted[i]}" in:\n${calls.join("\n")}`);
}

test.describe("livestreams", { concurrency: 8 }, () => {
  for (const [studio, n] of [["vmix", { intro: "INTRO", picture: "NO-CAMERA", outro: "OUTRO", mic: "MIC", quran: "QURAN" }], ["obs", { intro: "intro", picture: "picture", outro: "outro", mic: "mic", quran: "quran" }]]) {
    test(`a whole Friday on ${studio}`, async (t) => {
      const a = await setup(t, { studio, clock: "2027-01-01T12:38:30", automatic: ["jumuah"] });
      const T = +new Date("2027-01-01T12:45:00");
      const intro = await a.step("intro", "done"), start = await a.step("start", "done"), picture = await a.step("picture", "done");
      // 60 times faster than real: one tick (0.25 s) is 15 s, so allow 30 s
      for (const [s, at] of [[intro, -300e3], [start, 0], [picture, 10e3]]) assert.ok(new Date(s.doneAt) - T - at >= 0 && new Date(s.doneAt) - T - at < 60e3, `${s.id} at ${s.doneAt}`);
      assert.equal((await a.status()).studio.streaming, true);
      assert.equal((await a.status()).studio.mic, true);
      await a.press("outro");
      await until(async () => !(await a.status()).studio.streaming, "stream off");
      inOrder(await a.calls(), [`show ${n.intro}`, `sound ${n.mic} off`, `sound ${n.quran} on`, "stream on", `sound ${n.mic} on`, `show ${n.picture}`, `show ${n.outro}`, "stream off", `sound ${n.mic} off`]);
      assert.equal((await a.calls()).filter((c) => c === "stream on").length, 1);
    });
  }

  test("automatic off: nothing moves", async (t) => {
    const a = await setup(t, { clock: "2027-01-01T12:39:00" });
    await until(async () => new Date((await a.status()).now) > new Date("2027-01-01T12:46:30"), "past the adhan");
    assert.deepEqual(await a.calls(), []);
  });

  test("started late: stream and mic still go on, in order", async (t) => {
    const a = await setup(t, { clock: "2027-01-01T12:52:00", automatic: ["jumuah"] });
    await a.step("picture", "done");
    inOrder(await a.calls(), ["show INTRO", "stream on", "sound MIC on", "show NO-CAMERA"]);
  });

  test("safety net: outro after 90 minutes, then stream off", async (t) => {
    const a = await setup(t, { clock: "2027-01-01T14:13:00", automatic: ["jumuah"] });
    await a.step("outro", "done");
    await until(async () => (await a.calls()).includes("stream off"), "stream off");
    assert.ok(!(await a.calls()).includes("stream on"), "far too late to start");
  });

  test("a missing Quran never keeps the mic off", async (t) => {
    const a = await setup(t, { clock: "2027-01-01T12:44:00", automatic: ["jumuah"], missing: "QURAN" });
    await a.step("picture", "done");
    assert.equal((await a.status()).studio.mic, true);
  });

  test("a button for an input that is not in vMix says so", async (t) => {
    const a = await setup(t, { clock: "2027-01-01T12:00:00", missing: "OUTRO" });
    assert.match((await a.press("outro")).error, /OUTRO is missing in vMix/);
    assert.ok(!(await a.press("picture")).error);
    assert.ok(!(await a.calls()).includes("show OUTRO"));
  });

  test("Taraweeh by itself: no Quran sound, no outro by itself", async (t) => {
    const a = await setup(t, { live: { kind: "taraweeh", date: "2027-02-10", time: "20:15" }, clock: "2027-02-10T20:09:00", automatic: ["taraweeh"] });
    await a.step("picture", "done");
    const s = await a.status();
    assert.deepEqual(s.steps.map((x) => x.id), ["check", "intro", "start", "picture"]);
    const calls = await a.calls();
    inOrder(calls, ["show INTRO", "sound MIC off", "stream on", "sound MIC on", "show NO-CAMERA"]);
    assert.ok(!calls.includes("sound QURAN on"));
  });

  // A lecture first, close to live; then Taraweeh further behind. One button, the stream stays on
  const EVENING = { live: { kind: "lecture", date: "2027-02-10", time: "19:00", prepared: [{ kind: "lecture", name: "Lecture", time: "19:00" }, { kind: "taraweeh", name: "Taraweeh", time: "20:15" }] },
    next: { kind: "taraweeh", time: "20:15" }, clock: "2027-02-10T20:12:00", automatic: ["taraweeh"], delay: { camera: 0.25, taraweeh: 2 } };
  test("from the lecture to Taraweeh on vmix", async (t) => {
    const a = await setup(t, EVENING);
    for (const x of ["picture", "mic", "title"]) await a.press(x);
    await a.press("stream", { on: true });
    await until(async () => new Date((await a.status()).now) > new Date("2027-02-10T20:17:00"), "past the Isha adhan");
    assert.ok(!(await a.calls()).includes("show INTRO"), "Taraweeh does not break into the lecture by itself");
    const s = await a.press("switch", { kind: "taraweeh" });
    assert.deepEqual([s.kind, s.delay, s.studio.streaming, s.studio.mic, s.studio.title, s.studio.verses], ["taraweeh", { seconds: 2, error: null }, true, true, false, true]);
    await sleep(700); // a few more rounds of the loop: still no intro and the mic stays on
    const raw = await a.raw(), after = raw.slice(raw.findIndex((c) => c.fn === "SetFrameDelay" && c.value === "60"));
    assert.ok(after.length, "cameras 2 s behind at 30 frames a second");
    assert.deepEqual(after.map((c) => [c.fn, c.input]), [["SetFrameDelay", "CAMERA"], ["AudioOn", "MIC-DELAYED"], ["AudioOff", "MIC"], ["OverlayInput3In", "VERSES"]]);
    assert.ok(!raw.some((c) => /StopStreaming|^Merge$/.test(c.fn) && c.input === "INTRO"));
    assert.ok(a.posts.some(([url, b]) => url === "/api/delay" && b.seconds === 2), "the verse bar knows");
    await a.press("mic");
    assert.equal((await a.status()).studio.mic, false);
    assert.equal((await a.raw()).at(-1).input, "MIC-DELAYED");
  });

  test("from the lecture to Taraweeh on obs", async (t) => {
    const a = await setup(t, { ...EVENING, studio: "obs" });
    await a.press("stream", { on: true });
    const s = await a.press("switch", { kind: "taraweeh" }), { state } = await a.raw();
    assert.deepEqual([s.kind, s.delay, s.studio.streaming], ["taraweeh", { seconds: 2, error: null }, true]);
    assert.deepEqual([state.inputs.mic.offset, state.filters["Camera/Stream delay"].delay_ms, state.filters["Camera/Stream delay"].kind], [2250, 2000, "async_delay_filter"]);
    await a.press("panic"); // the filter is there now: only its setting changes, and the mic is still the same one
    assert.equal(state.inputs.mic.muted, true);
  });

  test("without cameras only the sound runs behind, and the no-camera screen makes room", async (t) => {
    const a = await setup(t, { ...EVENING, automatic: [], cameras: [] });
    for (const x of ["picture", "mic"]) await a.press(x);
    const s = await a.press("switch", { kind: "taraweeh" });
    assert.deepEqual([s.delay, s.studio.mic, s.studio.program], [{ seconds: 2, error: null }, true, "NO-CAMERA"]);
    const raw = await a.raw();
    assert.ok(raw.some((c) => c.fn === "AudioOn" && c.input === "MIC-DELAYED") && !raw.some((c) => c.fn === "SetFrameDelay"));
    await until(() => a.posts.some(([url, b]) => url === "/api/on" && b.verses === true), "told that the verses are in");
    await a.press("verses");
    await until(() => a.posts.some(([url, b]) => url === "/api/on" && b.verses === false), "told that they are out");
  });

  test("a camera that is not in the list is never put out of step", async (t) => {
    const a = await setup(t, { ...EVENING, studio: "obs", cameras: [] }), s = await a.press("switch", { kind: "taraweeh" });
    assert.deepEqual(s.delay, { seconds: 0, error: "no cameras in masjid.json" });
  });

  test("without a delayed microphone nothing runs behind", async (t) => {
    const a = await setup(t, { ...EVENING, missing: "MIC-DELAYED" });
    await a.press("mic");
    const s = await a.press("switch", { kind: "taraweeh" });
    assert.deepEqual([s.delay.seconds, s.delay.error, s.studio.mic], [0, "MIC-DELAYED is missing in vMix", true]);
    assert.ok(!(await a.raw()).some((c) => c.fn === "SetFrameDelay" && c.value !== "0"));
  });

  test("the jumuah switch does not start Taraweeh", async (t) => {
    const a = await setup(t, { live: { kind: "taraweeh", date: "2027-02-10", time: "20:15" }, clock: "2027-02-10T20:14:00", automatic: ["jumuah"] });
    await until(async () => new Date((await a.status()).now) > new Date("2027-02-10T20:17:00"), "past the start");
    assert.deepEqual(await a.calls(), []);
  });

  test("lecture and fundraiser: buttons only, two on one day", async (t) => {
    const a = await setup(t, { live: { kind: "fundraiser", date: "2027-02-06", time: "20:00" }, clock: "2027-02-06T19:58:00", automatic: ["jumuah", "taraweeh"] });
    await a.press("auto", { on: true });
    assert.equal((await a.status()).automatic, false);
    assert.deepEqual((await a.status()).steps, []);
    await a.press("intro"); await a.press("stream", { on: true }); await a.press("mic"); await a.press("picture"); await a.press("title"); await a.press("fundraiser");
    let s = (await a.status()).studio;
    assert.deepEqual([s.streaming, s.mic, s.title, s.fundraiser, s.program], [true, true, false, true, "NO-CAMERA"], "donations take the title bar away");
    await a.press("title"); s = (await a.status()).studio;
    assert.deepEqual([s.title, s.fundraiser], [true, false], "and the other way round");
    for (let i = 0; i < 2; i++) {
      await a.press("stream", { on: true }); await a.press("outro");
      s = (await a.status()).studio;
      assert.deepEqual([s.title, s.fundraiser, s.program], [false, false, "OUTRO"]);
      await until(async () => !(await a.status()).studio.streaming, "stream off " + i);
    }
  });

  test("outro by mistake: skip keeps the stream on", async (t) => {
    const a = await setup(t, { clock: "2027-01-01T13:00:00", speed: 30 });
    await a.press("stream", { on: true }); await a.press("outro"); await a.press("skip", { step: "end" });
    await sleep(4000); // two minutes on the agent's clock
    assert.equal((await a.status()).studio.streaming, true);
  });

  test("panic: intro, mic off, overlays away, automatic off", async (t) => {
    const a = await setup(t, { clock: "2027-01-01T13:00:00", speed: 1, automatic: ["jumuah"] });
    await a.press("mic"); await a.press("title");
    const s = await a.press("panic");
    assert.deepEqual([s.automatic, s.studio.program, s.studio.mic, s.studio.title], [false, "INTRO", false, false]);
  });
});
