// A stand-in for OBS with obs-websocket 5, for trials and tests. It never streams anything.
// node studio/fake-obs.js [port]        GET /calls shows what was asked so far
// FAKE_PASSWORD=...  ask for this password     FAKE_MISSING=a,b  leave these names out
// FAKE_STUDIO_MODE=1 studio mode is on
const http = require("node:http");
const { createHash, randomBytes } = require("node:crypto");

const sha = (algorithm, s) => createHash(algorithm).update(s).digest("base64");

function createState({ missing = [], studio = false }) {
  const item = (id, sourceName, extra) => ({ sceneItemId: id, sourceName, sceneItemEnabled: false, sourceType: "OBS_SOURCE_TYPE_INPUT", isGroup: null, ...extra });
  const scenes = {
    intro: [item(1, "quran")],
    picture: [item(1, "Camera", { sceneItemEnabled: true }), item(2, "title"), item(3, "verses")],
    outro: [item(1, "Lower third", { sceneItemEnabled: true, sourceType: "OBS_SOURCE_TYPE_SCENE", isGroup: true })],
    Spare: [],
  };
  const groups = { "Lower third": [item(1, "title")] };
  const input = (inputKind, audio) => ({ inputKind, audio, muted: false, mul: 1, media: "OBS_MEDIA_STATE_STOPPED", amp: 0.5 });
  const inputs = {
    mic: input("wasapi_input_capture", true), quran: input("ffmpeg_source", true),
    title: input("browser_source", true), verses: input("browser_source", true), Camera: input("dshow_input", false),
  };
  for (const name of missing) {
    delete scenes[name];
    delete inputs[name];
    for (const list of [...Object.values(scenes), ...Object.values(groups)]) {
      const i = list.findIndex((x) => x.sourceName === name);
      if (i >= 0) list.splice(i, 1);
    }
  }
  const transitions = [["Snijden", "cut_transition", true], ["Vervagen", "fade_transition", false], ["Veeg", "swipe_transition", false]]
    .map(([transitionName, transitionKind, transitionFixed]) => ({ transitionName, transitionKind, transitionFixed }));
  return { scenes, groups, inputs, transitions, transition: "Veeg", duration: 300, program: Object.keys(scenes)[0],
    filters: {}, preview: Object.keys(scenes)[0], streaming: false, studio, stalled: false };
}

class Fail extends Error { constructor(code, comment) { super(comment); this.code = code; } }

function handle(state, type, data) {
  const inputOf = () => Object.hasOwn(state.inputs, data.inputName) ? state.inputs[data.inputName] : fail(600, `No source was found by the name of \`${data.inputName}\`.`);
  const audio = () => { const i = inputOf(); return i.audio ? i : fail(604, "The specified input does not support audio."); };
  const fail = (code, comment) => { throw new Fail(code, comment); };
  const items = (from) => Object.hasOwn(from, data.sceneName) ? from[data.sceneName] : fail(600, `No source was found by the name of \`${data.sceneName}\`.`);
  const itemOf = () => items({ ...state.scenes, ...state.groups }).find((x) => x.sceneItemId === data.sceneItemId) || fail(600, "No scene item was found.");
  switch (type) {
    case "GetVersion": return { obsVersion: "31.0.0", obsWebSocketVersion: "5.5.0", rpcVersion: 1 };
    case "GetStreamStatus": return { outputActive: state.streaming, outputReconnecting: false };
    case "StartStream": if (state.streaming) fail(500, ""); state.streaming = true; return;
    case "StopStream": if (!state.streaming) fail(501, ""); state.streaming = false; return;
    case "GetSceneList": return { currentProgramSceneName: state.program, scenes: Object.keys(state.scenes).map((sceneName, sceneIndex) => ({ sceneName, sceneIndex })) };
    case "GetCurrentProgramScene": return { sceneName: state.program, currentProgramSceneName: state.program };
    case "SetCurrentProgramScene": items(state.scenes); state.program = data.sceneName; return;
    case "GetStudioModeEnabled": return { studioModeEnabled: state.studio };
    case "GetSceneItemList": return { sceneItems: items(state.scenes) };
    case "GetGroupSceneItemList": return { sceneItems: items(state.groups) };
    case "SetSceneItemEnabled": itemOf().sceneItemEnabled = !!data.sceneItemEnabled; return;
    case "GetInputList": return { inputs: Object.entries(state.inputs).map(([inputName, i]) => ({ inputName, inputKind: i.inputKind, unversionedInputKind: i.inputKind })) };
    case "GetInputMute": return { inputMuted: audio().muted };
    case "SetInputMute": audio().muted = !!data.inputMuted; return;
    case "GetInputVolume": { const { mul } = audio(); return { inputVolumeMul: mul, inputVolumeDb: mul > 0 ? 20 * Math.log10(mul) : -100 }; }
    case "SetInputVolume":
      if (!(data.inputVolumeMul >= 0 && data.inputVolumeMul <= 20)) fail(402, "Volume out of range.");
      audio().mul = data.inputVolumeMul; return;
    case "SetInputAudioSyncOffset":
      if (!(data.inputAudioSyncOffset >= -950 && data.inputAudioSyncOffset <= 20000)) fail(402, "Offset out of range.");
      audio().offset = data.inputAudioSyncOffset; return;
    case "CreateSourceFilter": case "SetSourceFilterSettings": {
      if (!Object.hasOwn(state.inputs, data.sourceName)) fail(600, "No source was found.");
      const id = data.sourceName + "/" + data.filterName;
      if (type === "CreateSourceFilter" ? state.filters[id] : !state.filters[id]) fail(type === "CreateSourceFilter" ? 601 : 600, "Filter.");
      state.filters[id] = { kind: data.filterKind, ...state.filters[id], ...data.filterSettings }; return;
    }
    case "GetMediaInputStatus": return { mediaState: inputOf().media, mediaDuration: null, mediaCursor: null };
    case "TriggerMediaInputAction": {
      const i = inputOf(), action = String(data.mediaAction).replace("OBS_WEBSOCKET_MEDIA_INPUT_ACTION_", "");
      if (action === "RESTART" || (action === "PLAY" && i.media === "OBS_MEDIA_STATE_PAUSED")) i.media = "OBS_MEDIA_STATE_PLAYING";
      else if (action === "PAUSE" && i.media === "OBS_MEDIA_STATE_PLAYING") i.media = "OBS_MEDIA_STATE_PAUSED";
      else if (action === "STOP") i.media = "OBS_MEDIA_STATE_STOPPED";
      return;
    }
    case "GetSceneTransitionList": return { currentSceneTransitionName: state.transition, transitions: state.transitions };
    case "SetCurrentSceneTransition":
      if (!state.transitions.some((t) => t.transitionName === data.transitionName)) fail(600, "No scene transition was found by that name.");
      state.transition = data.transitionName; return;
    case "SetCurrentSceneTransitionDuration": state.duration = data.transitionDuration; return;
    default: fail(204, "Your request type is not valid.");
  }
}

// ---------- websocket framing ----------

function frame(opcode, payload) {
  const n = payload.length, head = Buffer.alloc(n < 126 ? 2 : n < 65536 ? 4 : 10);
  head[0] = 0x80 | opcode;
  if (n < 126) head[1] = n;
  else if (n < 65536) { head[1] = 126; head.writeUInt16BE(n, 2); }
  else { head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([head, payload]);
}

// Calls onMessage(text) for every whole message; answers ping and close itself.
function reader(socket, onMessage) {
  let buffer = Buffer.alloc(0), parts = [];
  return (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 2) {
      const fin = buffer[0] & 0x80, opcode = buffer[0] & 0x0f, masked = buffer[1] & 0x80;
      let length = buffer[1] & 0x7f, at = 2;
      if (length === 126) { if (buffer.length < 4) return; length = buffer.readUInt16BE(2); at = 4; }
      else if (length === 127) { if (buffer.length < 10) return; length = Number(buffer.readBigUInt64BE(2)); at = 10; }
      if (!masked || length > 1 << 24) return socket.destroy(); // clients must mask
      if (buffer.length < at + 4 + length) return;
      const mask = buffer.subarray(at, at + 4), payload = Buffer.from(buffer.subarray(at + 4, at + 4 + length));
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      buffer = buffer.subarray(at + 4 + length);
      if (opcode === 8) return socket.end(frame(8, payload.subarray(0, 2)));
      if (opcode === 9) socket.write(frame(10, payload));
      else if (opcode < 8) { // text, binary or continuation
        parts.push(payload);
        if (fin) { const text = Buffer.concat(parts).toString("utf8"); parts = []; onMessage(text); }
      }
    }
  };
}

// ---------- server ----------

async function startFakeObs({ port = 0, password, missing, studio } = {}) {
  const state = createState({ missing, studio }), calls = [], clients = new Set();

  const server = http.createServer((req, res) => {
    if (req.method !== "GET" || req.url !== "/calls") return res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(calls));
  });

  server.on("upgrade", (req, socket, head) => {
    const key = req.headers["sec-websocket-key"];
    if (!key) return socket.destroy();
    const protocol = String(req.headers["sec-websocket-protocol"] || "").includes("obswebsocket.json") ? "Sec-WebSocket-Protocol: obswebsocket.json\r\n" : "";
    socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
      `Sec-WebSocket-Accept: ${sha("sha1", key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")}\r\n${protocol}\r\n`);
    const salt = randomBytes(16).toString("base64"), challenge = randomBytes(16).toString("base64");
    const client = { socket, identified: false, events: 0 };
    const send = (op, d) => socket.writable && socket.write(frame(1, Buffer.from(JSON.stringify({ op, d }))));
    const close = (code) => { const b = Buffer.alloc(2); b.writeUInt16BE(code); socket.end(frame(8, b)); };
    client.send = send;
    clients.add(client);

    const read = reader(socket, (text) => {
      if (state.stalled) return;
      let message;
      try { message = JSON.parse(text); } catch { return close(4002); }
      const { op, d = {} } = message;
      if (op === 1) {
        if (password && d.authentication !== sha("sha256", sha("sha256", password + salt) + challenge)) return close(4009);
        client.identified = true;
        client.events = d.eventSubscriptions ?? 2047;
        calls.push({ type: "Identify", data: { eventSubscriptions: client.events } });
        return send(2, { negotiatedRpcVersion: 1 });
      }
      if (!client.identified) return close(4007);
      if (op === 3) {
        client.events = d.eventSubscriptions ?? 2047;
        calls.push({ type: "Reidentify", data: { eventSubscriptions: client.events } });
        return send(2, { negotiatedRpcVersion: 1 });
      }
      if (op !== 6) return close(4006);
      const data = d.requestData || {};
      calls.push({ type: d.requestType, data });
      let status = { result: true, code: 100 }, responseData;
      try { responseData = handle(state, d.requestType, data); }
      catch (e) { status = { result: false, code: e.code || 205, comment: e.message }; }
      send(7, { requestType: d.requestType, requestId: d.requestId, requestStatus: status, responseData });
    });
    socket.on("data", read);
    socket.on("error", () => {});
    socket.on("close", () => clients.delete(client));
    send(0, { obsWebSocketVersion: "5.5.0", rpcVersion: 1, ...(password ? { authentication: { challenge, salt } } : {}) });
    if (head.length) read(head);
  });

  const meters = setInterval(() => {
    const inputs = Object.entries(state.inputs).filter(([, i]) => i.audio).map(([inputName, i]) => {
      const out = i.muted ? 0 : i.amp * i.mul;
      return { inputName, inputLevelsMul: [[out / 2, out, i.amp], [out / 4, out / 2, i.amp / 2]] };
    });
    for (const c of clients) if (c.identified && c.events & (1 << 16) && !state.stalled)
      c.send(5, { eventType: "InputVolumeMeters", eventIntent: 1 << 16, eventData: { inputs } });
  }, 50);

  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(port, "127.0.0.1", resolve); });

  return {
    state, calls, port: server.address().port, url: `ws://127.0.0.1:${server.address().port}`,
    get connections() { return clients.size; },
    close() {
      clearInterval(meters);
      for (const c of clients) c.socket.destroy();
      server.closeAllConnections();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

module.exports = { startFakeObs };

if (require.main === module) {
  const env = process.env;
  startFakeObs({
    port: Number(process.argv[2] ?? 4455),
    password: env.FAKE_PASSWORD,
    missing: (env.FAKE_MISSING || "").split(",").map((s) => s.trim()).filter(Boolean),
    studio: env.FAKE_STUDIO_MODE === "1",
  }).then((fake) => console.log(`Fake OBS on ${fake.url}`), (e) => { console.error(e.message); process.exitCode = 1; });
}
