// The numbers of the fundraiser: typed on the edit page, or read from a Google Sheet (masjid.json fundraiser.source).
// read() gives the same shape for both:
//   { title, goal, raised, iban, donateUrl, focus, milestones: [{label, target, raised, complete, at}], actions, sponsors, bar, source, error }
// target = size of the milestone itself, at = the total where it sits on the bar, bar = how far the bar is filled.
const fs = require("fs");
const path = require("path");
const keys = require("./keys");

const MAX = 1e9, POLL = 3000, TIMEOUT = 5000;
const READER = "https://opensheet.elk.sh"; // gives a Google Sheet as JSON (github.com/benborgers/opensheet); keeps an answer for 30 seconds

// Which columns a sheet uses. "key"/"value" is a two-column list of settings; the rest are one row per item.
const ENGLISH = {
  strict: false, key: "key", value: "value", none: "none",
  keys: { title: "title", goal: "goal", raised: "raised", unassigned: "unassigned", iban: "iban", donateUrl: "donate_url", focus: "focus",
    sponsors: "sponsors", sponsorTarget: "sponsor_target", sponsorAmount: "sponsor_amount", showSponsors: "show_sponsors", showActions: "show_actions" },
  milestone: { label: "milestone_label", target: "milestone_target", total: "milestone_total", raised: "milestone_raised", complete: "milestone_complete", visible: "milestone_visible" },
  action: { id: "action_id", title: "action_title", text: "action_text", count: "action_count", target: "action_target", complete: "action_complete", visible: "action_visible" },
};
// masjid.json fundraiser.columns: only the names that differ. strict: only "✔" is yes; an empty box and "X" are no.
// donate: { name, is, link, visible } takes the donate link from a list of links.
function columns(c) {
  const base = ENGLISH;
  return { ...base, ...c, keys: { ...base.keys, ...(c || {}).keys }, milestone: { ...base.milestone, ...(c || {}).milestone }, action: { ...base.action, ...(c || {}).action } };
}

// "€ 1.234,56", "1,234.56", "500,-" or a number; NaN when it is not an amount
function amount(v) {
  if (typeof v === "number") return v;
  let s = String(v ?? "").replace(/[€$£\s\u00a0]/g, "").replace(/[.,]-+$/, "");
  if (s === "" || s === "-") return 0;
  if (!/^-?[\d.,]+$/.test(s)) return NaN;
  const dot = s.lastIndexOf("."), comma = s.lastIndexOf(",");
  if (dot >= 0 && comma >= 0) s = s.split(dot > comma ? "," : ".").join("").replace(",", ".");
  else if (/^-?\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, "");
  else s = s.replace(",", ".");
  return Number(s);
}
const cents = (n) => Math.round(n * 100) / 100;
const link = (s) => (/^https?:\/\/\S+$/i.test(s) ? s : "");

// ---------- the sheet ----------
const problem = (message) => Object.assign(new Error(message), { short: true }); // only these may reach a page: others can hold the address

// A link or id of a Google Sheet goes through the reader; any other address already gives the rows itself
function sheetAddress(sheet, reader, tab) {
  const s = String(sheet || "").trim(), m = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]{20,})(?:\/(?:edit|view)?)?(?:[?#].*)?$/.exec(s);
  const id = m ? m[1] : /^[\w-]{20,}$/.test(s) ? s : "";
  return id ? `${String(reader || READER).trim().replace(/\/+$/, "")}/${id}/${encodeURIComponent(tab || "1")}` : s;
}

function csv(text) {
  const first = text.split("\n")[0], sep = first.split(";").length > first.split(",").length ? ";" : ",";
  const rows = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') cell += text[++i]; else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === sep || c === "\n") { rows[rows.length - 1].push(cell); cell = ""; if (c === "\n") rows.push([]); }
    else if (c !== "\r") cell += c;
  }
  rows[rows.length - 1].push(cell);
  const [head, ...rest] = rows;
  return rest.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ""]).filter(([h]) => h)));
}

function parseRows(body) {
  const text = body.replace(/^\uFEFF/, "").trim();
  if (text.startsWith("<")) throw problem("not a JSON or CSV sheet");
  let rows;
  try { rows = /^[[{]/.test(text) ? JSON.parse(text) : csv(text); } catch { throw problem("cannot be read"); }
  if (!Array.isArray(rows) || !rows.length) throw problem("no rows");
  return rows.filter((r) => r && typeof r === "object");
}

function fromRows(rows, col) {
  const cell = (row, name) => (name && row[name] != null ? String(row[name]).trim() : "");
  const num = (s, what) => { const n = amount(s); if (!(n >= 0 && n <= MAX)) throw problem(`${what} is not an amount`); return cents(n); };
  const yes = (s) => (col.strict ? /^[✔✓]$/ : /^(✔|✓|yes|ja|true|1|x)$/i).test(s);
  const on = (s) => (col.strict ? yes(s) : !/^(✘|no|nee|false|0)$/i.test(s));
  const kv = new Map();
  for (const r of rows) { const k = cell(r, col.key).toLowerCase(); if (k) kv.set(k, cell(r, col.value)); }
  const get = (k) => kv.get(String(col.keys[k]).toLowerCase());
  // a formula that is still loading or a wrong tab must not look like "nothing raised"
  if (get("goal") === undefined && get("raised") === undefined) throw problem("columns not found");
  const shown = (k) => get(k) === undefined || on(get(k));

  const raised = num(get("raised"), "Raised");
  const m = col.milestone;
  let sum = 0;
  const milestones = rows.filter((r) => cell(r, m.label) && on(cell(r, m.visible))).slice(0, 30).map((r) => {
    const target = num(cell(r, m.target), "Milestone");
    sum += target;
    return { label: cell(r, m.label).slice(0, 60), target, raised: Math.min(num(cell(r, m.raised), "Milestone"), target),
      at: cell(r, m.total) ? num(cell(r, m.total), "Milestone") : cents(sum), done: cell(r, m.complete) };
  });
  // money without a goal fills the bar from the start, together with what was given to the milestones it has reached
  let bar = raised;
  if (get("unassigned") !== undefined) {
    bar = num(get("unassigned"), "Unassigned");
    for (const x of milestones) { bar += x.raised; if (!on(x.done) || !x.done) break; }
  }
  for (const x of milestones) {
    x.complete = col.strict || x.done ? yes(x.done) : x.at <= bar || (x.target > 0 && x.raised >= x.target);
    delete x.done;
  }

  const a = col.action;
  // an odd cell in an action or at the sponsors only takes away that panel, never the total
  const orNull = (fn) => { try { return fn(); } catch { return null; } };
  const actions = !shown("showActions") ? [] : rows.filter((r) => cell(r, a.title) && on(cell(r, a.visible))).slice(0, 8).map((r, i) => orNull(() => {
    const count = num(cell(r, a.count), "Action"), target = num(cell(r, a.target), "Action"), done = cell(r, a.complete);
    return { id: cell(r, a.id) || "a" + (i + 1), title: cell(r, a.title).slice(0, 60), text: cell(r, a.text).slice(0, 120), count, target,
      complete: col.strict || done ? yes(done) : target > 0 && count >= target };
  })).filter(Boolean);

  const sponsors = !shown("showSponsors") ? null : orNull(() => {
    const count = num(get("sponsors"), "Sponsors"), target = num(get("sponsorTarget"), "Sponsors");
    return count || target ? { count, target, amount: num(get("sponsorAmount"), "Sponsors") } : null; // below zero once the goal is passed: no panel
  });
  const donate = col.donate && rows.find((r) => cell(r, col.donate.name).toLowerCase() === col.donate.is && on(cell(r, col.donate.visible)));
  const focus = (get("focus") || "").toLowerCase();
  const hit = focus && focus !== String(col.none).toLowerCase() && milestones.find((x) => x.label.toLowerCase() === focus);
  return {
    title: (get("title") || "").slice(0, 80), goal: num(get("goal"), "Goal"), raised, iban: (get("iban") || "").slice(0, 42), donateUrl: link(get("donateUrl") || (donate ? cell(donate, col.donate.link) : "")),
    focus: hit ? hit.label : null, milestones, actions,
    sponsors,
    bar: cents(bar),
  };
}

// ---------- typed by hand ----------
const EMPTY = { title: "", goal: 0, raised: 0, iban: "", donateUrl: "", focus: null, milestones: [], actions: [], sponsors: null };

function text(v, max, what) {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  if ([...s].length > max) throw new Error(`${what}: at most ${max} characters`);
  return s;
}
function number(v, what) {
  const n = amount(v);
  if (!(n >= 0 && n <= MAX)) throw new Error(`${what}: a number from 0`);
  return cents(n);
}
function list(v, max, what) {
  if (!Array.isArray(v) || v.length > max || v.some((x) => !x || typeof x !== "object")) throw new Error(`${what}: at most ${max} rows`);
  return v;
}

const CHECK = {
  title: (v) => text(v, 80, "Title"),
  goal: (v) => number(v, "Goal"),
  raised: (v) => number(v, "Raised"),
  iban: (v) => {
    const s = text(v, 42, "IBAN").toUpperCase();
    if (!/^[A-Z0-9 ]*$/.test(s)) throw new Error("IBAN: letters and digits only");
    return s;
  },
  donateUrl: (v) => {
    const s = text(v, 300, "Donate link");
    if (s && !link(s)) throw new Error("Donate link: starts with https://");
    return s;
  },
  focus: (v) => text(v, 40, "Focus") || null,
  milestones: (v) => list(v, 20, "Milestones").map((m, i) => {
    const what = `Milestone ${i + 1}`, label = text(m.label, 40, what), target = number(m.target, what + " amount");
    if (!label) throw new Error(what + ": name missing");
    if (!target) throw new Error(what + ": amount missing");
    return { label, target, raised: Math.min(number(m.raised, what + " collected"), target) };
  }),
  actions: (v) => list(v, 8, "Actions").map((a, i) => {
    const what = `Action ${i + 1}`, title = text(a.title, 40, what);
    if (!title) throw new Error(what + ": title missing");
    return { id: text(a.id, 20, what) || "a" + Date.now().toString(36) + i, title, text: text(a.text, 80, what + " text"),
      count: number(a.count, what + " count"), target: number(a.target, what + " target"), complete: a.complete === true };
  }),
  sponsors: (v) => {
    if (!v) return null;
    const s = { count: number(v.count, "Sponsors"), target: number(v.target, "Sponsor target"), amount: number(v.amount, "Amount per sponsor") };
    return s.count || s.target || s.amount ? s : null;
  },
};

function fromManual(d) {
  let sum = 0;
  const milestones = d.milestones.map((m) => ({ ...m, at: (sum = cents(sum + m.target)) }));
  // money given to a later milestone waits there; the rest fills the bar from the start
  let bar = Math.max(0, d.raised - milestones.reduce((n, m) => n + m.raised, 0));
  for (const m of milestones) { bar += m.raised; if (!(m.raised >= m.target || bar >= m.at)) break; }
  for (const m of milestones) m.complete = m.raised >= m.target || bar >= m.at;
  return { ...d, milestones, actions: d.actions.map((a) => ({ ...a, complete: a.complete || (a.target > 0 && a.count >= a.target) })), bar: cents(bar) };
}

// ---------- both ----------
function createFundraiser({ config, file, address = () => keys.env().FUNDRAISER_SHEET, reader = () => keys.env().FUNDRAISER_READER, poll = POLL, timeout = TIMEOUT }) {
  const settings = () => config().fundraiser || {};
  const source = () => (settings().source === "sheet" ? "sheet" : "manual");

  let manual = EMPTY, stamp = "", broken = false;
  function load() {
    try {
      const s = fs.statSync(file), now = s.mtimeMs + ":" + s.size;
      if (now === stamp) return;
      stamp = now;
      const d = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")), next = { ...EMPTY };
      for (const k of Object.keys(CHECK)) if (d[k] !== undefined) next[k] = CHECK[k](d[k]);
      manual = next; broken = false;
    } catch (e) {
      if (e.code === "ENOENT") return;
      broken = true;
      console.error("fundraiser file not used, keeping the last good one:", e.message);
    }
  }

  let good = null, raw = null, error = null, asked = 0, busy = null, key = "";
  async function fetchSheet(url, col) {
    try {
      if (!link(url)) throw problem("no address set");
      const r = await fetch(url, { signal: AbortSignal.timeout(timeout), cache: "no-store" });
      if (!r.ok) throw problem("HTTP " + r.status);
      const rows = parseRows(await r.text());
      raw = rows;
      good = fromRows(rows, col);
      error = null;
    } catch (e) { error = "Sheet: " + (e.short ? e.message : "not reachable"); }
  }
  async function sheet() {
    const s = settings(), url = sheetAddress(address(), reader() || s.reader, s.tab), col = columns(s.columns), now = JSON.stringify([url, col]);
    if (now !== key) { key = now; good = null; raw = null; error = null; asked = 0; busy = null; } // another sheet: its numbers, not the old ones
    if (!busy && Date.now() - asked >= poll) {
      asked = Date.now();
      const p = (busy = fetchSheet(url, col).finally(() => { if (busy === p) busy = null; }));
    }
    await busy;
    return { ...EMPTY, bar: 0, ...good, source: "sheet", error };
  }

  // The rows as the sheet gives them, for a donation overlay of the masjid's own
  async function rows() {
    if (source() !== "sheet" || !address()) throw Object.assign(new Error("No sheet set"), { code: 404 });
    await sheet();
    if (!raw) throw Object.assign(new Error(error || "Sheet: not reachable"), { code: 502 });
    return raw;
  }

  function typed() {
    load();
    return { ...fromManual(manual), source: "manual", error: broken ? "File not readable" : null };
  }

  async function read() { return source() === "sheet" ? sheet() : typed(); }

  // Only the fields that are sent change, so a page never wipes what it did not show. { add: 50 } adds a gift.
  function save(b) {
    if (source() === "sheet") throw new Error("The numbers come from the sheet");
    if (!b || typeof b !== "object" || Array.isArray(b)) throw new Error("Nothing to save");
    load();
    const next = { ...manual };
    for (const k of Object.keys(CHECK)) if (b[k] !== undefined) next[k] = CHECK[k](b[k]);
    if (b.add !== undefined) {
      const add = number(b.add, "Amount");
      if (!add) throw new Error("Amount: above 0");
      next.raised = number(next.raised + add, "Raised");
    }
    const names = next.milestones.map((m) => m.label);
    if (new Set(names).size !== names.length) throw new Error("Milestones: names must differ");
    if (next.focus && !names.includes(next.focus)) {
      if (b.focus !== undefined) throw new Error("Focus: unknown milestone");
      next.focus = null;
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (broken) fs.copyFileSync(file, file + ".broken");           // never lose what was typed earlier
    fs.writeFileSync(file + ".tmp", JSON.stringify(next, null, 2) + "\n");
    fs.renameSync(file + ".tmp", file);
    manual = next; broken = false; stamp = "";
    return typed();
  }

  return { read, rows, save };
}

module.exports = { createFundraiser, amount, sheetAddress };
