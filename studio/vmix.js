// vMix, over its HTTP API (Web Controller, port 8088). See index.js for what every function does.
const DEFAULT_URL = "http://127.0.0.1:8088/api";

function createVmix({ url, inputs: names, cameras = [], fps = 30, practice, log }) {
  const base = (process.env.VMIX_API || url || DEFAULT_URL).replace(/\/$/, "");

  let present = null; // the inputs at the last look
  async function call(fn, params = {}) {
    const q = new URLSearchParams({ Function: fn, ...params });
    if (process.env.STUDIO_NO_STREAM && fn === "StartStreaming") return log(`[trial] ${fn} blocked`);
    // vMix answers OK for an input that is not there, and does nothing
    if (params.Input && present && !present.has(params.Input)) throw new Error(`${params.Input} is missing in vMix`);
    if (practice) return log(`[practice] vMix ${fn} ${JSON.stringify(params)}`);
    let r;
    try { r = await fetch(`${base}/?${q}`, { signal: AbortSignal.timeout(4e3) }); }
    catch (e) { throw new Error(`${fn}${params.Input ? " " + params.Input : ""}: ${gone(e)}`); }
    if (!r.ok) throw new Error(`${fn}${params.Input ? " " + params.Input : ""}: vMix returned ${r.status}`);
    log(`vMix ${fn} ${JSON.stringify(params)}`);
  }
  const gone = (e) => (e.name === "TimeoutError" ? "vMix not responding" : "vMix not reachable");
  const attr = (a, n) => (a.match(new RegExp(`\\b${n}="([^"]*)"`)) || [])[1];
  const read = async (ms) => (await fetch(base, { signal: AbortSignal.timeout(ms) })).text();
  const list = (xml) => [...xml.matchAll(/<input\b([^>]*)>/g)].map((m) => m[1]);

  async function status() {
    try {
      const xml = await read(2e3), inputs = {}, byNumber = {};
      for (const a of list(xml)) {
        const title = plain(attr(a, "title") || "");
        byNumber[attr(a, "number")] = title;
        inputs[title] = { muted: attr(a, "muted") === "True", state: attr(a, "state"),
          // vMix reports amplitude, SetVolume takes the slider position: amplitude = (slider/100)^4
          volume: Math.round(100 * Math.pow(parseFloat(attr(a, "volume") || "100") / 100, 0.25)) };
      }
      present = new Set(Object.keys(inputs));
      // while streaming: <streaming channel1="True" channel2="True">True</streaming>
      const tag = (n) => (xml.match(new RegExp(`<${n}(?:\\s[^>]*)?>([^<]*)</${n}>`)) || [])[1];
      const overlays = [...xml.matchAll(/<overlay number="\d"[^>]*>([^<]+)<\/overlay>/g)].map((m) => byNumber[m[1]]).filter(Boolean);
      return { ok: true, version: tag("version"), streaming: tag("streaming") === "True", program: byNumber[tag("active")] || null, overlays, inputs };
    } catch (e) { return { ok: false, error: gone(e) }; }
  }

  async function level(name) {
    try {
      const a = list(await read(500)).find((x) => plain(attr(x, "title") || "") === name);
      if (!a) return { level: null, source: "vmix-no-mic-input" };
      if (attr(a, "muted") === "True") return { level: 0, source: "vmix-mic-off" };
      const amp = Math.max(parseFloat(attr(a, "meterF1") || "0"), parseFloat(attr(a, "meterF2") || "0"));
      return { level: require("./index").loudness(amp), source: "vmix-mic:" + name };
    } catch { return { level: null, source: "no-vmix" }; }
  }

  return {
    name: "vMix", practice, status, level,
    show: (name, { cut } = {}) => call(cut ? "CutDirect" : "Merge", cut ? { Input: name } : { Input: name, Duration: "1000" }),
    // the title bar has overlay channel 1, the donation counter 2, the verses 3
    overlay: (name, on) => call(`OverlayInput${name === names.title ? 1 : name === names.verses ? 3 : 2}${on ? "In" : "Out"}`, { Input: name }),
    async delay({ picture }) { for (const name of cameras) await call("SetFrameDelay", { Input: name, Value: String(Math.round(picture * fps)) }); },
    sound: (name, on) => call(on ? "AudioOn" : "AudioOff", { Input: name }),
    async play(name) { await call("Restart", { Input: name }); await call("AudioOn", { Input: name }); await call("Play", { Input: name }); },
    resume: (name) => call("Play", { Input: name }),
    pause: (name) => call("Pause", { Input: name }),
    volume: (name, value) => call("SetVolume", { Input: name, Value: String(Math.round(value)) }),
    fade: (name, value, ms) => call("SetVolumeFade", { Input: name, Value: `${Math.round(value)},${ms}` }),
    stream: (on) => call(on ? "StartStreaming" : "StopStreaming"),
    close() {},
  };
}

const plain = (s) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

module.exports = { createVmix };
