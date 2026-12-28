// OBS, over obs-websocket 5 (OBS 28+, port 4455). See index.js for what every function does.
// Protocol: github.com/obsproject/obs-websocket, docs/generated/protocol.md
const { createHash } = require("node:crypto");

const DEFAULT_URL = "ws://127.0.0.1:4455";
const METERS = 1 << 16; // InputVolumeMeters: high volume, only sent when asked for
const METERS_IDLE = 5e3; // stop asking this long after the last level()
const MEDIA = ["ffmpeg_source", "vlc_source"];
const DOWN = "OBS not reachable", SLOW = "OBS not responding", DENIED = "OBS password is wrong";

function createObs({ url, password, inputs: names, cameras = [], practice, log }) {
  const address = process.env.OBS_URL || url || DEFAULT_URL;
  const fades = new Map(); // input name -> the fade running on it
  let current = null, seq = 0, idle = null;

  // ---------- connection: made on first use, shared, made again after a drop ----------

  function connect() {
    const c = { pending: new Map(), waiting: new Set(), opened: false, dead: false, meters: false, meter: null };
    c.ready = new Promise((resolve, reject) => { c.resolve = resolve; c.reject = reject; });
    c.ready.catch(() => {});
    current = c;
    c.timer = setTimeout(() => drop(c, c.opened ? SLOW : DOWN), 4e3);
    try { c.ws = new WebSocket(address); } catch { drop(c, DOWN); return c; }
    c.ws.onopen = () => { c.opened = true; };
    c.ws.onerror = () => drop(c, DOWN);
    c.ws.onclose = (e) => drop(c, e.code === 4009 ? DENIED : DOWN);
    c.ws.onmessage = (e) => { try { receive(c, JSON.parse(e.data)); } catch (err) { log(`OBS message not understood: ${err.message}`); } };
    return c;
  }

  function receive(c, { op, d }) {
    if (op === 0) { // Hello
      const hello = { rpcVersion: 1, eventSubscriptions: 0 };
      if (d.authentication) {
        if (!password) return drop(c, DENIED);
        const hash = (s) => createHash("sha256").update(s).digest("base64");
        hello.authentication = hash(hash(password + d.authentication.salt) + d.authentication.challenge);
      }
      send(c, 1, hello);
    } else if (op === 2) { // Identified (also the answer to Reidentify)
      clearTimeout(c.timer);
      c.resolve();
    } else if (op === 5 && d.eventType === "InputVolumeMeters") {
      c.meter = { at: Date.now(), inputs: d.eventData.inputs };
      for (const wake of [...c.waiting]) wake();
    } else if (op === 7) { // RequestResponse
      const done = c.pending.get(d.requestId), s = d.requestStatus;
      if (done) done(s.result ? null : Object.assign(new Error(s.comment || `OBS error ${s.code}`), { code: s.code }), d.responseData || {});
    }
  }

  const send = (c, op, d) => c.ws.send(JSON.stringify({ op, d }));

  function drop(c, why) {
    if (c.dead) return;
    c.dead = true;
    if (current === c) current = null;
    clearTimeout(c.timer);
    c.reject(new Error(why));
    for (const done of [...c.pending.values()]) done(new Error(why));
    for (const wake of [...c.waiting]) wake();
    try { c.ws?.close(); } catch {}
  }

  // one request, answered within ms (connecting included)
  function request(type, data, ms = 4e3) {
    const c = current || connect();
    return new Promise((resolve, reject) => {
      const id = String(++seq);
      const done = (err, value) => { clearTimeout(timer); c.pending.delete(id); err ? reject(err) : resolve(value); };
      const timer = setTimeout(() => {
        const why = c.opened ? SLOW : DOWN; // Windows takes about 2 s to refuse a closed port
        done(new Error(why));
        if (ms >= 1500) drop(c, why); // a silent connection is thrown away
      }, ms);
      c.pending.set(id, done);
      // only send if nobody gave up on it in the meantime
      c.ready.then(() => { if (c.pending.has(id)) send(c, 6, { requestType: type, requestId: id, requestData: data }); }).catch((e) => done(e));
    });
  }

  // requests that share one time limit
  const within = (ms) => { const end = Date.now() + ms; return (type, data) => request(type, data, Math.max(1, end - Date.now())); };

  // ---------- reading ----------

  // Where a source sits in a scene, also inside groups (and nested scenes when `nested`).
  // `seen` = it shows when that scene is on: its own item and every item around it are enabled.
  async function find(ask, scene, source, nested, group = false, visited = new Set()) {
    if (visited.has(scene)) return [];
    visited.add(scene);
    const { sceneItems } = await ask(group ? "GetGroupSceneItemList" : "GetSceneItemList", { sceneName: scene });
    const found = [];
    for (const item of sceneItems) {
      if (item.sourceName === source) found.push({ sceneName: scene, sceneItemId: item.sceneItemId, seen: item.sceneItemEnabled });
      else if (item.isGroup || (nested && item.sourceType === "OBS_SOURCE_TYPE_SCENE")) {
        const inner = await find(ask, item.sourceName, source, nested, !!item.isGroup, visited);
        found.push(...inner.map((f) => ({ ...f, seen: f.seen && item.sceneItemEnabled })));
      }
    }
    return found;
  }

  const slider = (mul) => Math.round(100 * Math.min(1, Math.cbrt(Math.max(0, mul))));
  const multiplier = (value) => Math.pow(Math.min(100, Math.max(0, Number(value) || 0)) / 100, 3);

  async function status() {
    try {
      const ask = within(2e3);
      const [version, stream, scene, inputList, sceneList] = await Promise.all(
        ["GetVersion", "GetStreamStatus", "GetCurrentProgramScene", "GetInputList", "GetSceneList"].map((t) => ask(t)));
      const program = scene.sceneName || scene.currentProgramSceneName || null;
      const scenes = new Set(sceneList.scenes.map((s) => s.sceneName));
      const kinds = new Map(inputList.inputs.map((i) => [i.inputName, i.unversionedInputKind || i.inputKind]));
      const inputs = {};
      await Promise.all(Object.values(names).map(async (name) => {
        if (scenes.has(name)) return (inputs[name] = { muted: false, volume: 100, state: "Running" });
        if (!kinds.has(name)) return;
        const entry = (inputs[name] = { muted: false, volume: 100, state: "Running" });
        const inputName = { inputName: name };
        try {
          const [mute, vol] = await Promise.all([ask("GetInputMute", inputName), ask("GetInputVolume", inputName)]);
          entry.muted = mute.inputMuted;
          entry.volume = slider(vol.inputVolumeMul);
        } catch (e) { if (e.code !== 604) throw e; } // 604: this input has no sound
        if (MEDIA.includes(kinds.get(name))) {
          const { mediaState } = await ask("GetMediaInputStatus", inputName);
          entry.state = /_(PLAYING|OPENING|BUFFERING)$/.test(mediaState) ? "Running" : "Paused";
        }
      }));
      const overlays = [];
      if (program) await Promise.all([names.title, names.fundraiser, names.verses].filter((n) => kinds.has(n)).map(async (n) => {
        if ((await find(ask, program, n, true)).some((f) => f.seen)) overlays.push(n);
      }));
      return { ok: true, version: version.obsVersion, streaming: stream.outputActive, program, overlays, inputs };
    } catch (e) { return { ok: false, error: e.message === DOWN || e.message === DENIED ? e.message : SLOW }; }
  }

  // ---------- loudness ----------

  function subscribe(c, on) {
    if (c.dead || c.meters === on) return;
    c.meters = on;
    c.meter = null;
    send(c, 3, { eventSubscriptions: on ? METERS : 0 });
  }

  // the latest meter reading, waiting a moment for one if there is none
  function reading(c) {
    if (c.meter && Date.now() - c.meter.at < 500) return Promise.resolve(c.meter.inputs);
    return new Promise((resolve) => {
      const wake = () => { clearTimeout(timer); c.waiting.delete(wake); resolve(c.meter && Date.now() - c.meter.at < 500 ? c.meter.inputs : null); };
      const timer = setTimeout(wake, 400);
      c.waiting.add(wake);
    });
  }

  async function level(name) {
    try {
      let mute;
      try { mute = await request("GetInputMute", { inputName: name }, 500); }
      catch (e) {
        if (e.code === 600 || e.code === 604) return { level: null, source: "obs-no-mic-input" };
        throw e;
      }
      const c = current;
      subscribe(c, true);
      clearTimeout(idle);
      idle = setTimeout(() => { if (current) subscribe(current, false); }, METERS_IDLE);
      idle.unref();
      if (mute.inputMuted) return { level: 0, source: "obs-mic-off" };
      const list = await reading(c);
      if (!list) return { level: null, source: "no-obs" };
      const meter = list.find((i) => i.inputName === name);
      // OBS only meters inputs that are in use: not listed = not heard
      if (!meter) return { level: 0, source: "obs-mic-off" };
      // per channel [magnitude, peak, peak before the fader]
      const amp = Math.max(0, ...meter.inputLevelsMul.map((ch) => ch[1]));
      return { level: require("./index").loudness(amp), source: "obs-mic:" + name };
    } catch { return { level: null, source: "no-obs" }; }
  }

  // ---------- actions ----------

  async function act(what, run) {
    if (practice) return log(`[practice] OBS ${what}`);
    try { await run(); } catch (e) { throw new Error(`${what}: ${e.message}`); }
    log(`OBS ${what}`);
  }
  const media = (name, action) => request("TriggerMediaInputAction", { inputName: name, mediaAction: "OBS_WEBSOCKET_MEDIA_INPUT_ACTION_" + action });
  const mute = (name, muted) => request("SetInputMute", { inputName: name, inputMuted: muted });
  const setVolume = (name, mul) => request("SetInputVolume", { inputName: name, inputVolumeMul: mul });

  // transitions are picked by kind: OBS translates their names
  const show = (name, { cut } = {}) => act(`${cut ? "cut" : "fade"} to ${name}`, async () => {
    const list = await request("GetSceneTransitionList");
    const wanted = list.transitions.find((t) => t.transitionKind === (cut ? "cut_transition" : "fade_transition"));
    if (wanted) await request("SetCurrentSceneTransition", { transitionName: wanted.transitionName });
    if (!cut) await request("SetCurrentSceneTransitionDuration", { transitionDuration: 1000 });
    // also transitions the program screen when studio mode is on
    await request("SetCurrentProgramScene", { sceneName: name });
  });

  const overlay = (name, on) => act(`${name} ${on ? "on" : "off"}`, async () => {
    const { scenes } = await request("GetSceneList");
    const found = (await Promise.all(scenes.map((s) => find(request, s.sceneName, name, false)))).flat();
    if (!found.length) throw new Error(`no scene has "${name}"`);
    await Promise.all(found.map(({ sceneName, sceneItemId }) => request("SetSceneItemEnabled", { sceneName, sceneItemId, sceneItemEnabled: !!on })));
  });

  // Stop the fade on an input. Gives the step still on its way, so a new volume lands after it.
  function cancel(name) {
    const job = fades.get(name);
    if (!job) return;
    fades.delete(name);
    clearTimeout(job.timer);
    job.wake?.();
    return job.busy;
  }

  async function slide(name, job, value, ms) {
    const live = () => fades.get(name) === job;
    const step = (mul) => (job.busy = setVolume(name, mul));
    const { inputVolumeMul } = await request("GetInputVolume", { inputName: name });
    const from = slider(inputVolumeMul), to = Math.min(100, Math.max(0, value)), start = Date.now();
    while (live()) {
      const part = ms > 0 ? Math.min(1, (Date.now() - start) / ms) : 1;
      await step(multiplier(from + (to - from) * part));
      if (part === 1) break;
      if (live()) await new Promise((resolve) => { job.wake = resolve; job.timer = setTimeout(resolve, 50); });
    }
  }

  async function fade(name, value, ms) {
    cancel(name);
    if (practice) return log(`[practice] OBS fade ${name} to ${value} in ${ms} ms`);
    log(`OBS fade ${name} to ${value} in ${ms} ms`);
    const job = {};
    fades.set(name, job);
    slide(name, job, value, ms)
      .catch((e) => log(`OBS fade ${name}: ${e.message}`))
      .finally(() => { if (fades.get(name) === job) fades.delete(name); });
  }

  // The sound has a delay of its own in OBS; a camera gets a filter for it, made the first time
  const FILTER = "Stream delay";
  const delay = ({ picture, sound }) => act(`delay ${picture} s`, async () => {
    for (const sourceName of cameras) {
      const filter = { sourceName, filterName: FILTER, filterSettings: { delay_ms: Math.round(picture * 1000) } };
      try { await request("SetSourceFilterSettings", filter); }
      catch (e) { if (e.code !== 600) throw e; await request("CreateSourceFilter", { ...filter, filterKind: "async_delay_filter" }); }
    }
    await request("SetInputAudioSyncOffset", { inputName: names.mic, inputAudioSyncOffset: Math.round(sound * 1000) });
  });

  async function stream(on) {
    if (on && process.env.STUDIO_NO_STREAM) return log("[trial] StartStream blocked");
    await act(`${on ? "start" : "stop"} stream`, async () => {
      const { outputActive } = await request("GetStreamStatus");
      if (outputActive === !!on) return;
      // 500 = already running, 501 = not running: someone else was first
      await request(on ? "StartStream" : "StopStream").catch((e) => { if (e.code !== (on ? 500 : 501)) throw e; });
    });
  }

  return {
    name: "OBS", practice, status, level, show, overlay, delay, fade, stream,
    sound: (name, on) => act(`sound ${on ? "on" : "off"} ${name}`, () => mute(name, !on)),
    play: (name) => act(`play ${name}`, async () => { await mute(name, false); await media(name, "RESTART"); }),
    resume: (name) => act(`resume ${name}`, async () => {
      // PLAY does nothing on a stopped source, that one has to be started again
      const { mediaState } = await request("GetMediaInputStatus", { inputName: name });
      await media(name, /_(STOPPED|NONE|ERROR)$/.test(mediaState) ? "RESTART" : "PLAY");
    }),
    pause: (name) => act(`pause ${name}`, () => media(name, "PAUSE")),
    volume(name, value) {
      const busy = cancel(name);
      return act(`volume ${name} ${Math.round(value)}`, async () => {
        await busy?.catch(() => {});
        await setVolume(name, multiplier(value));
      });
    },
    close() {
      for (const name of [...fades.keys()]) cancel(name);
      clearTimeout(idle);
      if (current) drop(current, DOWN);
    },
  };
}

module.exports = { createObs };
