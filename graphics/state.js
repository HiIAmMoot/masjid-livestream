/*
 * Shared by all screens: what is on now, the texts and the looks of the masjid.
 *
 * window.MASJID comes from /masjid.js (name, labels, links, looks). The state comes from /api/state on
 * the same server (or ?api=<url>), asked every 5 s: kind of livestream, topic, speaker, date, time.
 * When the looks change, the page takes them over without reloading.
 * ?demo shows a sample instead. URL params override the state, for previews and tests:
 *   ?kind=lecture&titleNl=..&titleAr=..&speakerNl=..&speakerAr=..&showTitle=0&date=2026-12-25&time=13:30&night=12&readingNl=..&readingAr=..
 *   &flyer=<name from /api/flyer, or sample>
 *   &now=2026-12-25T12:38:20 (pretend clock)   &static (title bar without animation)
 *   &thumbBase=<image url> (own photo, text on top)   &thumbCustom=<image url> (own finished thumbnail)
 *
 * A page calls LIVE.onState(render). render(state) must be idempotent.
 * An element with data-label="soon" and children [own language, bar, Arabic] is filled from the labels;
 * data-label="*Kicker" takes the label of the kind that is on (jumuahKicker, lectureKicker, ...).
 */
(function () {
  const params = new URLSearchParams(location.search);
  const api = params.get("api") || "/api/state" + (params.has("kind") ? "?kind=" + encodeURIComponent(params.get("kind")) : "");
  if (params.has("preview") && document.body.dataset.transparent !== undefined) document.body.classList.add("preview-transparent");

  const locale = () => (MASJID.language === "en" ? "en-GB" : MASJID.language); // 25 December, not December 25
  const label = (k) => MASJID.labels[k] || ["", ""];

  function withParams(s) {
    const o = structuredClone(s);
    o.kind = params.get("kind") || o.kind || "jumuah";
    for (const k of ["titleNl", "titleAr", "speakerNl", "speakerAr", "date", "time", "flyer", "readingNl", "readingAr"]) if (params.has(k)) o[k] = params.get(k);
    if (params.has("night")) o.night = Number(params.get("night")) || null;
    if (params.has("showTitle")) o.showTitle = params.get("showTitle") !== "0";
    o.links = o.links || MASJID.links;
    o.thumbnail = { base: params.get("thumbBase"), custom: params.get("thumbCustom") };
    // Taraweeh without a topic: the night is the title
    if (o.night && !o.titleNl && !o.titleAr) o.nightOnly = true, [o.titleNl, o.titleAr] = label("night").map((t) => t && `${t} ${o.night}`);
    return clip(o);
  }

  // ---- looks ----
  let looks = MASJID.version, draft = false;
  // the version in the address makes the browser fetch a changed logo or photo
  const image = (src) => (src.startsWith("/assets/") ? `${src}?v=${MASJID.version}` : src);
  function dress() {
    document.documentElement.lang = MASJID.language;
    for (const img of document.querySelectorAll("img[data-image]")) {
      const src = image("/assets/" + img.dataset.image);
      if (img.getAttribute("src") !== src) img.src = src;
    }
  }
  async function newLooks() {
    const m = await (await fetch("/api/looks", { cache: "no-store" })).json();
    const old = document.getElementById("theme"), link = old.cloneNode();
    link.href = "/theme.css?v=" + m.version;
    await new Promise((resolve, reject) => { link.onload = resolve; link.onerror = () => { link.remove(); reject(); }; old.after(link); });
    old.remove();                                     // only when the new one is in: never a moment without colours
    window.MASJID = m; looks = m.version;
    dress();
  }
  // The Looks page shows a change here before it is saved: { type: "looks", masjid, css }
  addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data || e.data.type !== "looks") return;
    draft = true;
    window.MASJID = e.data.masjid;
    let st = document.getElementById("draft");
    if (!st) { st = document.createElement("style"); st.id = "draft"; document.getElementById("theme").after(st); }
    st.textContent = e.data.css;
    dress();
    if (last) emit(last);
    if (document.fonts) document.fonts.ready.then(() => { if (last) emit(last); });
  });

  // ---- state ----
  const listeners = [];
  let current = null, last = null;
  function emit(raw) {
    last = raw;
    current = withParams(raw);
    if (draft) current.links = MASJID.links;
    for (const el of document.querySelectorAll("[data-label]")) duo(el, ...label(el.dataset.label.replace("*", current.kind)));
    for (const fn of listeners) fn(current);
    dress(); // a page can add pictures while drawing; they need the version too
  }

  // Never stops: when the server is briefly away (restart, studio loading the page again) the page keeps
  // the last good state. Before the first answer it asks every 2 s, after that every 5 s.
  async function poll() {
    if (params.has("demo")) {
      const [nl, ar] = MASJID.speaker;
      return emit({ kind: "jumuah", date: day(now()), time: null, titleNl: "Topic", titleAr: "الموضوع", speakerNl: nl, speakerAr: ar, showTitle: true });
    }
    try {
      const r = await fetch(api, { cache: "no-store" });
      if (r.ok) {
        const s = await r.json();
        if (s.looks && s.looks !== looks && !draft) await newLooks().catch(() => {});
        emit(s);
      }
    } catch { /* keep showing the last good state */ }
    setTimeout(poll, last ? 5000 : 2000);
  }

  // Measure again once the fonts are in (in the studio they can arrive after the first render)
  if (document.fonts) document.fonts.ready.then(() => { if (last) emit(last); });

  // ---- formatting ----
  const day = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  const noon = (iso) => new Date(iso + "T12:00:00");
  const fmt = {
    date: (iso) => noon(iso).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    dateShort: (iso) => noon(iso).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" }),
    // Hijri date, Umm al-Qura
    hijriAr: (iso) => noon(iso).toLocaleDateString("ar-SA-u-ca-islamic-umalqura-nu-arab", { day: "numeric", month: "long", year: "numeric" }),
    money: (n) => new Intl.NumberFormat(locale(), { style: "currency", currency: MASJID.currency, minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n),
    hasTitle: (s) => !!(s.showTitle && (s.titleNl || s.titleAr)),
    // the given date (local) at HH:MM
    at(hhmm, base = new Date()) {
      const [h, m] = hhmm.split(":").map(Number), d = new Date(base);
      d.setHours(h, m, 0, 0);
      return d;
    },
  };

  // Shrink the text until el fits in its box
  // (height limit = the CSS max-height of el; glyph overhang from a tight line-height does not count)
  function fit(el, max, min) {
    let size = max;
    el.style.fontSize = size + "px";
    // max-height may be in em, so read it again at every size
    const maxH = () => parseFloat(getComputedStyle(el).maxHeight) || Infinity;
    const tooBig = () => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > maxH() + size * 0.25;
    while (size > min && tooBig()) { size -= 2; el.style.fontSize = size + "px"; }
  }

  // Longest texts; the dashboard does not accept more, and longer text from anywhere else is cut off with an ellipsis
  const MAX = { titleNl: 70, titleAr: 60, speakerNl: 40, speakerAr: 40 };
  function clip(s) {
    for (const [k, n] of Object.entries(MAX)) if (typeof s[k] === "string" && [...s[k]].length > n) s[k] = [...s[k]].slice(0, n - 1).join("").trimEnd() + "…";
    return s;
  }

  // Text size from the length of the text: table = [[up to n characters, px], ...]; fit() is only the safety net
  function scale(el, table, min) {
    const n = [...(el.textContent || "")].length;
    fit(el, (table.find(([len]) => n <= len) || table[table.length - 1])[1], min);
  }

  // Fill a pair (own language | Arabic); the | is hidden when one side is empty.
  // maxWidth (px): a pair that does not fit on one row is stacked, own language on top, no bar.
  function duo(el, nl, ar, maxWidth) {
    const [n, bar, a] = el.children;
    n.textContent = nl || "";
    a.textContent = ar || "";
    n.classList.toggle("hidden", !nl);
    a.classList.toggle("hidden", !ar);
    bar.classList.toggle("hidden", !(nl && ar));
    el.classList.remove("stacked");
    if (maxWidth && el.scrollWidth > maxWidth) el.classList.add("stacked");
  }

  // ?now= pretends another moment (screenshots); otherwise the real clock
  const nowOffset = params.has("now") ? new Date(params.get("now")) - Date.now() : 0;
  function now() { return new Date(Date.now() + (nowOffset || 0)); }

  window.LIVE = { now, MAX, fmt, fit, scale, duo, label, image, onState(fn) { listeners.push(fn); if (current) fn(current); } };
  dress();
  poll();
})();
