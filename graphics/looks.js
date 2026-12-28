/* The Looks page. It keeps a draft: the previews show it at once (postMessage), the screens only after Save.
   Needs /masjid.js, language.js, /theme.js and dashboard.js. */
const COLORS = { main: "Background", mainDark: "Background dark", mainLight: "Glow", accent: "Arabic and lines", accentStrong: "Lines on light",
  accentDark: "Arabic on light", paper: "Light background", ink: "Text on light", muted: "Quiet text", action: "Buttons on this PC" };
// each set in the order of COLORS
const set = (s) => Object.fromEntries(Object.keys(COLORS).map((k, i) => [k, "#" + s.split(" ")[i]]));
const PALETTES = {
  "Navy & gold": THEME.LOOKS.colors,
  "Green & gold": set("17493b 0d2e25 2c6e5a e8ca7d b8934a 755a1c f6f4ec 12231e 54645e 1f6f5a"),
  "Burgundy": set("5c1f2e 38101b 85354a ecd09a bf9552 7d581f f9f4ef 2a151a 6b575b 8a2f45"),
  "Teal": set("0f4c57 082f37 1f7280 ecd7a2 b99a58 725a22 f3f6f5 10262a 52666a 14707c"),
  "Sand": set("66503a 463524 8c7150 f7e6bd c3a164 755720 fbf7ee 2b2218 6d6252 7a5f3c"),
  "Black & gold": set("1c1c1f 0b0b0c 3b372e e2c278 b8954a 76581a f7f4ec 181714 5d5a52 6e5a2a"),
};
// [text, background, what to call it]
const PAIRS = [["paper", "main", "Light text on Background"], ["accent", "main", "Arabic and lines on Background"], ["ink", "paper", "Text on light"],
  ["accentDark", "paper", "Arabic on light"], ["mainDark", "accent", "Background dark on Arabic and lines (label above the title)"]];
const FONTS = { text: ["Text", ["Fustat"]], arabic: ["Arabic", ["Naskh", "Amiri"]], arabicTitle: ["Arabic titles", ["Amiri", "Naskh"]] };
const IMAGES = { logo: "Logo", emblem: "Emblem", pattern: "Pattern", thumbnail: "Thumbnail photo" };
const LINKS = { whatsapp: "WhatsApp channel", instagram: "Instagram", facebook: "Facebook", website: "Website" };
const TEXT_NAMES = { soon: "Before the start", left: "Above the countdown", thanks: "Thank you", connect: "Above the QR codes", website: "Under the website",
  follow: "Follow", whatsapp: "WhatsApp", dayHour: "Days and hours, short", night: "Ramadan night", juz: "Juz" };
const FUND_NAMES = { Goal: "Goal", Raised: "Raised", Of: "Of", Donate: "Above the account", Pay: "Above the donate code", Actions: "Actions", Sponsors: "Sponsors", PerSponsor: "Per sponsor" };
const KIND_NAMES = { Kicker: "What it is", Card: "Above the clock", Time: "Above the start time", Now: "When it starts", Word: "Large word at the start", Next: "Next time" };

const clone = structuredClone;
const pick = (m) => clone({ name: m.name, nameAr: m.nameAr, looks: m.looks, labels: m.labels, links: m.links });
const base = clone(MASJID);                    // what the server has
let saved = pick(MASJID), draft = pick(MASJID), extraCss = "", saving = false;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const changedKeys = () => Object.keys(draft).filter((k) => !same(draft[k], saved[k]));
const colors = () => draft.looks.colors;

// ---------- previews ----------
function message() {
  const css = THEME.css(draft.looks, { version: base.version, ratio: base.ratio }) + extraCss;
  // a half-typed address is not shown: no code can be made for it
  const links = Object.fromEntries(Object.entries(draft.links).map(([k, v]) => [k, /^https?:\/\//i.test(v) ? v : ""]));
  return { type: "looks", masjid: { ...base, ...draft, links }, css };
}
const send = (frame) => frame.contentWindow.postMessage(message(), location.origin);
const sendAll = () => document.querySelectorAll("#grid iframe").forEach(send);
$("grid").addEventListener("load", (e) => { if (e.target.tagName === "IFRAME") send(e.target); }, true);

let kind = "jumuah", hasDonations = false;
function showPreviews() {
  const d = new Date(), date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const [speakerNl, speakerAr] = base.speaker[0] || base.speaker[1] ? base.speaker : ["Imam", "الإمام"];
  // a pretended clock, so the countdown has something to show
  const q = new URLSearchParams({ kind, date, time: "13:30", now: date + "T13:17:00", showTitle: "1", speakerNl, speakerAr,
    titleNl: base.language === "nl" ? "Geduld in moeilijke tijden" : "Patience in hard times", titleAr: "الصبر عند الشدائد" });
  if (kind === "taraweeh") q.set("night", "12");
  previews($("grid"), [["Intro", "intro.html?" + q, ""], ["No camera", "no-camera.html?mic=demo&" + q, ""], ["Title bar", "title-bar.html?static&" + q, "over"],
    ["Outro", "outro.html?" + q, ""], ["Thumbnail", "thumbnail.html?" + q, "thumb"], ...(hasDonations ? [["Donations", "fundraiser.html?demo&kind=fundraiser", "over"]] : [])]);
  photo();
  fitPreviews();
}
const photo = () => document.querySelectorAll("#grid .photo").forEach((i) => { i.src = "/assets/thumbnail?v=" + base.version; });

// As large as possible with all of them in view
function fitPreviews() {
  const g = $("grid"), n = g.classList.contains("big") ? 1 : g.children.length, W = g.clientWidth, H = g.clientHeight;
  let w = 0;
  for (let cols = 1; cols <= 3; cols++) {
    const rows = Math.ceil(n / cols);
    w = Math.max(w, Math.min((W - (cols - 1) * 14) / cols, ((H - rows * 24 - (rows - 1) * 14) / rows) * 16 / 9));
  }
  w = Math.max(160, Math.floor(w));
  g.style.setProperty("--w", w + "px"); g.style.setProperty("--s", w / 1920); g.style.setProperty("--st", w / 1280);
}
new ResizeObserver(fitPreviews).observe($("grid"));
$("grid").onclick = (e) => {
  const box = e.target.closest(".box");
  if (!box) return;
  const on = !$("grid").classList.contains("big");
  for (const f of $("grid").children) f.classList.toggle("on", on && f === box.parentElement);
  $("grid").classList.toggle("big", on);
  fitPreviews();
  setTimeout(sendAll, 100); // a screen that was hidden measures its texts again
};

async function showKinds() {
  let kinds = {};
  try { kinds = (await getJson("/api/state")).kinds; } catch { return setTimeout(showKinds, 3000); }
  $("kinds").replaceChildren(...Object.entries(kinds).map(([k, { name }]) => {
    const b = document.createElement("button"); b.type = "button"; b.textContent = t(name); b.dataset.kind = k;
    b.setAttribute("aria-pressed", k === kind);
    b.onclick = () => { kind = k; for (const x of $("kinds").children) x.setAttribute("aria-pressed", x === b); showPreviews(); };
    return b;
  }));
}

// ---------- the form ----------
$("palettes").innerHTML = Object.entries(PALETTES).map(([name, c]) =>
  `<button type="button" data-palette="${esc(name)}"><span>${[c.main, c.mainDark, c.accent, c.paper].map((x) => `<i style="background:${x}"></i>`).join("")}</span>${esc(t(name))}</button>`).join("");
$("colors").innerHTML = Object.entries(COLORS).map(([k, name]) =>
  `<div class="row"><label for="c-${k}">${t(name)}</label><input type="color" id="c-${k}" data-color="${k}"><input data-hex="${k}" maxlength="7" spellcheck="false" aria-label="${t(`${name}, code`)}"></div>`).join("");
$("fonts").innerHTML = Object.entries(FONTS).map(([k, [name, own]]) =>
  `<div class="font"><label for="f-${k}">${t(name)}</label><select id="f-${k}" data-font="${k}">${own.map((f) => `<option>${f}</option>`).join("")}<option value="">${t("Font on this PC…")}</option></select>
   <input data-own="${k}" maxlength="60" placeholder="${t("Font name")}" aria-label="${t(`${name}: font name`)}"><div class="warn" data-fontwarn="${k}"></div></div>`).join("");
$("images").innerHTML = Object.entries(IMAGES).map(([k, name]) =>
  `<div class="img"><span class="pic ${k}"><img data-pic="${k}" alt=""></span><span>${t(name)}</span><button type="button" class="small" data-replace="${k}">${t("Replace")}</button>
   <input type="file" hidden data-file="${k}" accept="${k === "pattern" ? ".png,.svg" : ".png,.jpg,.jpeg,.webp,.svg"}"></div>`).join("");
$("nameOwn").maxLength = $("nameAr").maxLength = 60;
$("links").innerHTML = Object.entries(LINKS).map(([k, name]) =>
  `<div class="field"><label for="l-${k}">${t(name)}</label><input type="url" id="l-${k}" data-link="${k}" maxlength="300" placeholder="https://"><div class="warn" data-linkwarn="${k}"></div></div>`).join("");

// Texts in groups: one for all livestreams, one per kind
function textGroups() {
  const kinds = { jumuah: "Friday sermon", lecture: "Lecture", fundraiser: "Fundraiser", taraweeh: "Taraweeh", eid: "Eid prayer" };
  const groups = { all: ["All livestreams", []], ...Object.fromEntries(Object.entries(kinds).map(([k, n]) => [k, [n, []]])) };
  for (const key of Object.keys(draft.labels)) {
    const k = Object.keys(kinds).find((x) => key.startsWith(x) && key !== x), rest = k ? key.slice(k.length) : key;
    if (!k && /^fund[A-Z]/.test(key)) {
      if (MASJID.ownOverlay) continue; // an own overlay has its own texts
      groups.fundraiser[1].push([key, "Counter: " + (FUND_NAMES[key.slice(4)] || key.slice(4))]); continue; }
    groups[k || "all"][1].push([key, (k ? KIND_NAMES : TEXT_NAMES)[rest] || rest.replace(/([a-z])([A-Z])/g, "$1 $2")]);
  }
  return Object.values(groups).map(([title, list]) => `<details class="adv"><summary>${t(title)}</summary>` + list.map(([key, name]) => {
    const n = esc(t(name)), k = esc(key);
    return `<div class="text"><div class="name">${n}<button type="button" class="small" data-reset="${k}">${t("Reset")}</button></div><div class="two">
      <input data-label-key="${k}" data-side="0" maxlength="80" aria-label="${n}, ${esc(ownLanguage)}">
      <input data-label-key="${k}" data-side="1" maxlength="80" dir="rtl" aria-label="${n}, ${t("Arabic")}"></div></div>`;
  }).join("") + "</details>").join("");
}
$("texts").innerHTML = textGroups();

// Is a font really on this PC? A name that is not there is drawn exactly like the fallback
const canvas = document.createElement("canvas").getContext("2d");
function installed(font) {
  return ["monospace", "serif"].some((fallback) => {
    const width = (f) => { canvas.font = `40px ${f}`; return canvas.measureText("mmmmwwwliO0 ابجد").width; };
    return width(`"${font}", ${fallback}`) !== width(fallback);
  });
}
function fontWarn(k, text) {
  document.querySelector(`[data-fontwarn="${k}"]`).textContent = t(text);
}

function contrast(a, b) {
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

// Puts the draft into every field (start, undo, default, a colour set, after saving)
function fill() {
  const l = draft.looks;
  for (const k of Object.keys(COLORS)) {
    $("c-" + k).value = l.colors[k];
    document.querySelector(`[data-hex="${k}"]`).value = l.colors[k];
  }
  for (const [k, [, own]] of Object.entries(FONTS)) {
    const builtIn = own.includes(l.fonts[k]), input = document.querySelector(`[data-own="${k}"]`);
    $("f-" + k).value = builtIn ? l.fonts[k] : "";
    input.value = builtIn ? "" : l.fonts[k]; input.hidden = builtIn;
    fontWarn(k, builtIn || installed(l.fonts[k]) ? "" : "Not found on this PC");
  }
  $("corners").value = l.corners; $("pattern").checked = l.pattern;
  $("nameOwn").value = draft.name; $("nameAr").value = draft.nameAr;
  for (const el of document.querySelectorAll("[data-label-key]")) el.value = draft.labels[el.dataset.labelKey][el.dataset.side];
  for (const el of document.querySelectorAll("[data-link]")) el.value = draft.links[el.dataset.link];
  changed();
}

// After every change: previews, markers and warnings
function changed() {
  const dirty = changedKeys().length > 0;
  $("unsaved").hidden = !dirty;
  $("save").disabled = !dirty || saving; $("undo").disabled = !dirty || saving;
  $("default").disabled = same(draft.looks, THEME.check({}));
  for (const b of $("palettes").children) b.setAttribute("aria-pressed", same(PALETTES[b.dataset.palette], colors()));
  $("contrast").innerHTML = PAIRS.filter(([a, b]) => contrast(colors()[a], colors()[b]) < 4.5)
    .map(([, , what]) => `<div class="warn">${t(`Hard to read: ${what}`)}</div>`).join("");
  $("cornerSample").style.setProperty("--c", draft.looks.corners);
  for (const b of document.querySelectorAll("[data-reset]")) b.hidden = same(draft.labels[b.dataset.reset], base.standard[b.dataset.reset]);
  for (const [k] of Object.entries(LINKS)) document.querySelector(`[data-linkwarn="${k}"]`).textContent =
    draft.links[k] && !/^https?:\/\//i.test(draft.links[k]) ? t("Start with https://") : "";
  sendAll();
}
function edited() { say("msg", ""); changed(); }

function setColor(k, value) {
  colors()[k] = value.toLowerCase();
  $("c-" + k).value = colors()[k];
  edited();
}

document.querySelector("main").addEventListener("input", (e) => {
  const el = e.target, d = el.dataset;
  if (d.color) { document.querySelector(`[data-hex="${d.color}"]`).value = el.value; return setColor(d.color, el.value); }
  if (d.hex) { const m = /^#?([0-9a-f]{6})$/i.exec(el.value.trim()); return m && setColor(d.hex, "#" + m[1]); }
  if (d.font) {
    const input = document.querySelector(`[data-own="${d.font}"]`);
    input.hidden = !!el.value; input.value = ""; fontWarn(d.font, "");
    if (!el.value) return input.focus();
    draft.looks.fonts[d.font] = el.value;
  } else if (d.own) {
    const name = el.value.trim();
    try { THEME.check({ fonts: { [d.own]: name } }); } catch { return fontWarn(d.own, name ? "Letters, digits and spaces only" : ""); }
    draft.looks.fonts[d.own] = name;
    fontWarn(d.own, installed(name) ? "" : "Not found on this PC");
  } else if (d.labelKey) draft.labels[d.labelKey][d.side] = el.value;
  else if (d.link) draft.links[d.link] = el.value.trim();
  else if (el.id === "corners") draft.looks.corners = Number(el.value);
  else if (el.id === "pattern") draft.looks.pattern = el.checked;
  else if (el.id === "nameOwn") draft.name = el.value;
  else if (el.id === "nameAr") draft.nameAr = el.value;
  else return;
  edited();
});
document.querySelector("main").addEventListener("change", (e) => {
  const d = e.target.dataset;
  if (d.hex) e.target.value = colors()[d.hex];
  // "www.example.org" is meant as a web address
  if (d.link && /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(draft.links[d.link])) { e.target.value = draft.links[d.link] = "https://" + draft.links[d.link]; edited(); }
});

$("palettes").onclick = (e) => {
  const b = e.target.closest("button");
  if (b) { draft.looks.colors = clone(PALETTES[b.dataset.palette]); say("msg", ""); fill(); }
};
$("texts").addEventListener("click", (e) => {
  const k = e.target.dataset.reset;
  if (k) { draft.labels[k] = [...base.standard[k]]; say("msg", ""); fill(); }
});
$("default").onclick = () => { draft.looks = THEME.check({}); say("msg", ""); fill(); };
$("undo").onclick = () => { draft = clone(saved); say("msg", ""); fill(); };

$("save").onclick = async () => {
  const sent = Object.fromEntries(changedKeys().map((k) => [k, clone(draft[k])]));
  saving = true; say("msg", "Saving…"); changed();
  try {
    const m = await getJson("/api/looks", sent);
    Object.assign(base, m);
    saved = pick(m);
    for (const k of Object.keys(sent)) if (same(draft[k], sent[k])) draft[k] = clone(saved[k]); // changed while saving: stays
    saving = false;
    fill();
    say("msg", "Saved");
    $("name").textContent = m.name;
    $("theme").href = "/theme.css?v=" + m.version;
  } catch (e) { saving = false; changed(); say("msg", "Not saved: " + e.message, true); }
};
addEventListener("beforeunload", (e) => { if (changedKeys().length) { e.preventDefault(); e.returnValue = ""; } });

// ---------- pictures ----------
function showImages() {
  for (const img of document.querySelectorAll("[data-pic]")) img.src = `/assets/${img.dataset.pic}?v=${base.version}`;
}
$("images").onclick = (e) => { const k = e.target.dataset.replace; if (k) document.querySelector(`[data-file="${k}"]`).click(); };
$("images").addEventListener("change", async (e) => {
  const k = e.target.dataset.file, file = e.target.files && e.target.files[0];
  e.target.value = "";
  if (!k || !file) return;
  if (file.size > 10e6) return say("imgMsg", "At most 10 MB", true);
  if (!confirm(t(`Replace: ${IMAGES[k]}?\nIt is on the screens right away. The old one is kept.`))) return;
  say("imgMsg", "Uploading…");
  try {
    const r = await fetch("/api/looks/image?name=" + k, { method: "POST", headers: { "content-type": file.type.startsWith("image/") ? file.type : "image/png" }, body: file });
    const m = await r.json();
    if (!r.ok || m.error) throw new Error(m.error || "Server error " + r.status);
    base.version = m.version; base.ratio = m.ratio;
    showImages(); photo(); sendAll();
    $("theme").href = "/theme.css?v=" + m.version;
    say("imgMsg", "Replaced");
  } catch (err) { say("imgMsg", "Not replaced: " + err.message, true); }
});

// ---------- start ----------
(async () => {
  // the masjid's own extra CSS follows the generated part of /theme.css; the previews need it after the draft too
  const [css, donations] = await Promise.all([
    fetch("/theme.css", { cache: "no-store" }).then((r) => r.text()).catch(() => ""),
    fetch("fundraiser.html", { method: "HEAD" }).then((r) => r.ok).catch(() => false),
  ]);
  const generated = THEME.css(saved.looks, { version: base.version, ratio: base.ratio });
  extraCss = css.startsWith(generated) ? css.slice(generated.length) : "";
  hasDonations = donations;
  showImages();
  fill();
  showKinds();
  showPreviews();
})();
