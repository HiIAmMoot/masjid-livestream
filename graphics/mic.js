/*
 * microphone level for audio-reactive graphics.
 *
 *   LIVE.mic(fn)  calls fn(level) about 60 times a second, level 0..1 (smoothed).
 *
 * Source, chosen with ?mic=:
 *   (default) studio  the level of the microphone in vMix or OBS, via /api/level.
 *                     No studio: level 0 (the effect just breathes).
 *   browser           this browser's microphone (for testing; asks for permission).
 *   demo              a made-up speech-like signal (for previews).
 *   off               always 0.
 */
(function () {
  const mode = new URLSearchParams(location.search).get("mic") || "studio";
  let target = 0;   // latest raw level
  let level = 0;    // smoothed level handed to the page
  let source = mode;

  if (mode === "studio") {
    try {
      const es = new EventSource("/api/level");
      es.onmessage = (e) => {
        const d = JSON.parse(e.data);
        source = d.source;
        if (LIVE.verses !== !!d.verses) { LIVE.verses = !!d.verses; dispatchEvent(new Event("verses")); }
        target = typeof d.level === "number" ? d.level : 0;
      };
    } catch { /* no server: stays 0 */ }
  }

  if (mode === "browser" && navigator.mediaDevices) {
    navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
      const ctx = new AudioContext();
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Float32Array(an.fftSize);
      setInterval(() => {
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += v * v;
        const rms = Math.sqrt(sum / buf.length);
        target = rms > 0 ? Math.min(1, Math.max(0, (20 * Math.log10(rms) + 50) / 50)) : 0;
      }, 50);
    }).catch(() => { source = "browser-denied"; });
  }

  // Demo: syllables (fast bumps) inside phrases (slow on/off), like speech
  function demo(t) {
    const phrase = Math.max(0, Math.sin(t * 0.55) + Math.sin(t * 0.23 + 1) * 0.6);
    const syll = 0.5 + 0.5 * Math.sin(t * 9.3) * Math.sin(t * 5.1 + 2);
    return Math.min(1, phrase * (0.35 + 0.65 * syll));
  }

  const subs = [];
  function frame(now) {
    if (mode === "demo") target = demo(now / 1000);
    if (mode === "off") target = 0;
    // fast attack, slower release: reads as "speaking", not as flicker
    level += (target - level) * (target > level ? 0.35 : 0.08);
    for (const fn of subs) fn(level, source);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.LIVE = window.LIVE || {};
  window.LIVE.mic = (fn) => subs.push(fn);
})();
