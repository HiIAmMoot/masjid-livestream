// The pages for the operator in Dutch and English: nothing may stay untranslated.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { WORDS, translate, detect } = require("../graphics/language");
const ROOT = path.join(__dirname, ".."), read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const source = (f) => read(f).replace(/"([^"\n]*)" \+ /g, '"$1X" + '); // "text " + something

// changed for sure: every translation gets marked, so a text that is the same in Dutch counts too
const known = (s) => Object.hasOwn(WORDS.nl, s) || (() => {
  const marked = Object.keys(WORDS.nl).filter((k) => k.includes("{}")).some((k) => new RegExp("^" + k.split("{}").map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s\\S]+?") + "$").test(s));
  if (marked) return true;
  const i = s.indexOf(": ");
  return i > 0 && s.slice(i + 2).split(": ").every((x) => known(x) || !/[a-z]{3}/i.test(x)) && (known(s.slice(0, i)) || /^X/.test(s));
})();
const literal = (s) => s.replace(/\$\{[^{}]*\}/g, "X").replace(/\\n/g, "\n");
function missing(texts) { return [...new Set(texts)].filter((s) => /[a-z]{2}/i.test(s.replace(/X/g, "")) && !known(s)); }

test("the fixed texts of every page", () => {
  for (const f of ["graphics/index.html", "graphics/fundraiser-edit.html", "graphics/looks.html", "graphics/screens.html", "agent/control.html"]) {
    const page = read(f);
    assert.match(page, /language\.js/, f);
    const html = page.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, "").replace(/&amp;/g, "&");
    const texts = [...html.matchAll(/>([^<]+)</g)].map((m) => m[1].trim()).concat([...html.matchAll(/(?:aria-label|placeholder)="([^"]+)"/g)].map((m) => m[1]));
    assert.deepEqual(missing(texts), [], f);
  }
});

test("the texts the pages make themselves", () => {
  for (const f of ["graphics/index.html", "graphics/fundraiser-edit.html", "graphics/looks.js", "graphics/screens.html", "graphics/dashboard.js", "agent/control.html"]) {
    const s = source(f), found = [];
    for (const re of [/(?<![\w.])t\("([^"]+)"/g, /(?<![\w.])t\(`([^`]+)`/g, /say\([^,()]+, "([^"]+)"/g, /new Error\("([^"]+)"/g, /\? "([^"]+)" : /g]) found.push(...[...s.matchAll(re)].map((m) => literal(m[1])));
    // class names, orders and the like, never shown
    const code = /^(error|onair|on|live|active|end|now|own|big|sans|over|night|title|focus|milestones|actions|raised|base|custom|auto|decimal|numeric|sponsors|false|Geduld in moeilijke tijden|\.png.*|https?:.*| dir=.*)$/;
    assert.deepEqual(missing(found.filter((x) => !code.test(x))), [], f);
  }
  // lists of names in looks.js and the kinds and steps the server sends
  const looks = read("graphics/looks.js"), names = [...looks.slice(looks.indexOf("const COLORS"), looks.indexOf("const clone")).matchAll(/: "([A-Z][^"#]+)"|^  "([^"]+)": (?:THEME|set)|: \["([^"]+)"|, "([^"]+)"\]/gm)].map((m) => m[1] || m[2] || m[3] || m[4]);
  assert.ok(names.length > 45);
  assert.deepEqual(missing(names.filter((x) => !/^(Fustat|Naskh|Amiri)$/.test(x))), []);
  const { KINDS } = require("../server/streams"), { steps } = require("../agent/timeline"), t = { introMinutes: 5, pictureSeconds: 10, outroMinutes: 90 };
  assert.deepEqual(missing([...Object.values(KINDS).flatMap((k) => [k.name, k.start || ""]), ...steps("jumuah", t).map((x) => x.label), ...steps("taraweeh", t).map((x) => x.label), ...["planned", "now", "done", "missed", "skipped", "error"]]), []);
});

test("the errors the server and the studio can send", () => {
  // only at the start or when logging in, in a console
  const console_ = /^(HTTP |Workers AI|Studio:|Timing |Delay |Fundraiser overlay|masjid\.json: |Google|Login cancelled|The YouTube checkbox|No login within|YT_API_BASE|Unknown studio)/;
  for (const f of ["server/streams.js", "server/masjid.js", "server/fundraiser.js", "server/isha-time.js", "server/jumuah-time.js", "server/server.js", "server/youtube.js", "graphics/theme.js", "studio/vmix.js", "studio/obs.js", "agent/agent.js"]) {
    const found = [...source(f).matchAll(/(?:Error|problem|refuse)\((?:\d+, )?(?:"([^"]+)"|`([^`]+)`)/g)].map((m) => literal(m[1] || m[2])).map((s) => s.replace(/^: |: node server.*/g, "")); // a command stays as it is
    assert.deepEqual(missing(found.filter((s) => !console_.test(s))), [], f);
  }
});

test("putting texts together", () => {
  const nl = (s) => translate(s, "nl");
  assert.equal(nl("Not saved: Milestone 3 amount: a number from 0"), "Niet opgeslagen: Mijlpaal 3, bedrag: een getal vanaf 0");
  assert.equal(nl("Not saved: The website has no Isha time for this day yet: type the time in"), "Niet opgeslagen: De website heeft nog geen Isha-tijd voor deze dag: vul de tijd zelf in");
  assert.equal(nl("Missing in vMix: MIC, OUTRO"), "Ontbreekt in vMix: MIC, OUTRO");
  assert.equal(nl("MIC is missing in vMix\nOUTRO is missing in vMix"), "MIC ontbreekt in vMix\nOUTRO ontbreekt in vMix");
  assert.equal(nl("something else"), "something else");
  assert.equal(translate("Saved", "en"), "Saved");
  assert.equal(nl(""), ""); assert.equal(nl(null), "");
  for (const [k, v] of Object.entries(WORDS.nl)) assert.equal(k.split("{}").length, v.split("{}").length, k);
});

test("the language of the browser, else English", () => {
  for (const [wanted, want] of [[["nl-NL", "en"], "nl"], [["nl-BE"], "nl"], [["en-US", "nl"], "en"], [["ar", "nl"], "nl"], [["fr-FR"], "en"], [[], "en"], [[undefined], "en"]]) assert.equal(detect(wanted), want, String(wanted));
});
