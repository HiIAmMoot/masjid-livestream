// What the pages for the operator share (livestream, fundraiser, looks, screens). Needs /masjid.js and language.js.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
if ($("name")) $("name").textContent = MASJID.name;
if ($("control")) $("control").href = "http://127.0.0.1:" + MASJID.controlPort + "/" + languageParam;
// the masjid's own language, by its name in the language of this page
const ownLanguage = LANG === "en" ? MASJID.languageName : new Intl.DisplayNames(LANG, { type: "language" }).of(MASJID.language);
for (const el of document.querySelectorAll(".own")) el.textContent = `(${ownLanguage})`;

function say(id, text, bad) { $(id).textContent = t(text); $(id).classList.toggle("error", !!bad); }

// An error becomes an Error with a short message; errorsToo: give back { error } answers as they are
async function getJson(url, body, errorsToo) {
  let r;
  try { r = await fetch(url, body && { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); }
  catch { throw new Error("No connection"); }
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || (j.error && !errorsToo)) throw new Error((j && j.error) || "Server error " + r.status);
  return j;
}

// Length counters on every input with a maxlength. Typing past the maximum is blocked and a warning says why;
// pasted text that is too long is cut off, and the warning says so.
const cutBy = {}; // field id -> original length of text that was cut off
function warnCut(inp, original) { cutBy[inp.id] = original; inp.dispatchEvent(new Event("input")); }
function counters(root = document) {
  for (const inp of root.querySelectorAll("input[maxlength]")) {
    const lbl = document.querySelector(`label[for="${inp.id}"]`);
    if (!lbl || lbl.querySelector(".counter")) continue;
    const c = document.createElement("span"), w = document.createElement("div");
    c.className = "counter"; lbl.appendChild(c);
    w.className = "warn"; w.setAttribute("role", "status"); inp.after(w);
    const upd = () => {
      const n = [...inp.value].length, max = +inp.maxLength;
      c.textContent = `${n} / ${max}`; c.classList.toggle("full", n >= max);
      w.textContent = cutBy[inp.id] ? t(`Cut from ${cutBy[inp.id]} to ${max} characters.`) : n >= max ? t(`Max ${max} characters.`) : "";
      w.classList.toggle("cut", !!cutBy[inp.id]);
    };
    inp.addEventListener("input", (e) => { if (e.isTrusted) delete cutBy[inp.id]; upd(); });
    inp.addEventListener("paste", (e) => {
      const add = [...(e.clipboardData.getData("text") || "")].length, keep = [...inp.value].length - (inp.selectionEnd - inp.selectionStart);
      if (keep + add > inp.maxLength) setTimeout(() => warnCut(inp, keep + add));
    });
    upd();
  }
}
counters();

// list = [[name, address, "" | "over" (on a photo) | "thumb"], ...]. A page that did not change is not loaded again.
function previews(grid, list) {
  while (grid.children.length > list.length) grid.lastChild.remove();
  list.forEach(([name, url, cls], i) => {
    let f = grid.children[i];
    if (!f || f.dataset.cls !== cls) {
      const g = document.createElement("figure"); g.dataset.cls = cls;
      g.innerHTML = `<figcaption><span></span><a target="_blank">${t("open")}</a></figcaption><div class="box ${cls}">${cls === "over" ? '<img class="photo" src="/assets/thumbnail" alt="">' : ""}<iframe loading="lazy"></iframe></div>`;
      if (f) f.replaceWith(g); else grid.append(g);
      f = g;
    }
    f.querySelector("figcaption span").textContent = t(name);
    f.querySelector("a").href = url;
    const frame = f.querySelector("iframe");
    if (frame.getAttribute("src") !== url) frame.src = url;
  });
}
