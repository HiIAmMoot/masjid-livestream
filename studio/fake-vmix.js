// Fake vMix API for testing the agent without the real vMix (nothing is ever streamed).
// Keeps a little state (program, overlay, mute, streaming) and logs every function call.
// Run: node studio/fake-vmix.js [port]   then   VMIX_API=http://127.0.0.1:8099/api
// GET /calls returns the calls so far as JSON.
const http = require("http");
const PORT = Number(process.argv[2]) || 8099;
// FAKE_MISSING=QURAN leaves an input out (to test a broken template)
const missing = (process.env.FAKE_MISSING || "").split(",");
const names = ["MIC", "QURAN", "INTRO", "NO-CAMERA", "TITLE-BAR", "FUNDRAISER", "OUTRO", "VERSES", "MIC-DELAYED", "CAMERA"].filter((n) => !missing.includes(n));
const inputs = names.map((title, i) => ({ number: String(i + 1), title, muted: true, volume: 80, state: "Paused" }));
const st = { active: "3", overlays: { 1: "", 2: "", 3: "" }, streaming: false };
const calls = [];
const find = (v) => inputs.find((i) => i.title === v || i.number === v);

function xml() {
  const ins = inputs.map((i) => `<input key="k${i.number}" number="${i.number}" type="Browser" title="${i.title}" state="${i.state}" muted="${i.muted ? "True" : "False"}" volume="${100 * Math.pow(i.volume / 100, 4)}" meterF1="0" meterF2="0">${i.title}</input>`).join("");
  return `<vmix><version>29.0.0.45</version><inputs>${ins}</inputs><overlays><overlay number="1">${st.overlays[1]}</overlay><overlay number="2">${st.overlays[2]}</overlay><overlay number="3">${st.overlays[3]}</overlay></overlays>`
    + `<active>${st.active}</active><streaming>${st.streaming ? "True" : "False"}</streaming></vmix>`;
}

http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/calls") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify(calls)); }
  const fn = url.searchParams.get("Function");
  if (fn) {
    const inp = find(url.searchParams.get("Input") || "");
    calls.push({ t: Date.now(), fn, input: inp ? inp.title : url.searchParams.get("Input"), value: url.searchParams.get("Value") });
    if (url.searchParams.get("Input") && !inp) { res.writeHead(500); return res.end("Input not found"); }
    switch (fn) {
      case "Merge": case "CutDirect": st.active = inp.number; break;
      case "AudioOn": inp.muted = false; break;
      case "AudioOff": inp.muted = true; break;
      case "OverlayInput1In": case "OverlayInput2In": case "OverlayInput3In": st.overlays[fn[12]] = inp.number; break;
      case "OverlayInput1Out": case "OverlayInput2Out": case "OverlayInput3Out": st.overlays[fn[12]] = ""; break;
      case "StartStreaming": st.streaming = true; break;
      case "StopStreaming": st.streaming = false; break;
      case "Play": inp.state = "Running"; break;
      case "Pause": inp.state = "Paused"; break;
      case "SetVolume": inp.volume = Number(url.searchParams.get("Value")); break;
      case "SetVolumeFade": inp.volume = Number(String(url.searchParams.get("Value")).split(",")[0]); break;
    }
    res.writeHead(200); return res.end("Function completed successfully.");
  }
  res.writeHead(200, { "content-type": "text/xml" }); res.end(xml());
}).listen(PORT, "127.0.0.1", () => console.log(`fake vMix on http://127.0.0.1:${PORT}/api`));
