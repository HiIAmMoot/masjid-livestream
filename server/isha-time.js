// The Isha time of one day, for Taraweeh, from the place masjid.json names under "taraweeh":
//   { "source": "table", "url": "https://…", "column": "Isha" }          a page with a table: one row per day, the column with this heading
//   { "source": "json", "url": "https://…", "field": "days.{date}.isha" }   {date} becomes 2027-02-10
// Without a source the time is typed in on the Livestream page.
const text = (html) => html.replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const cells = (row) => [...row.matchAll(/<t[hd]\b[\s\S]*?<\/t[hd]>/gi)].map((m) => text(m[0]));

// Isha is in the evening; anything else is a mistake (e.g. another column)
function evening(t) {
  const m = /(?:^|\D)(\d{1,2})[:.](\d\d)(?!\d)/.exec(t || "");
  return m && +m[2] < 60 && +m[1] >= 17 && +m[1] <= 23 ? `${m[1]}:${m[2]}` : null;
}

// How a day can be written in the table: 10 feb, 10 februari, 2027-02-10, 10-02-2027
function dayPattern(date, language) {
  const [y, m, d] = date.split("-"), at = new Date(date + "T12:00:00");
  const months = ["short", "long"].map((month) => new Intl.DateTimeFormat(language, { month }).format(at).replace(".", "").toLowerCase());
  return new RegExp(`(?<![\\d-])(?:0?${+d} (?:${months.join("|")})(?![\\p{L}])|${date}|0?${+d}[-/]0?${+m}[-/]${y})(?!\\d)`, "iu");
}

function find(source, body, date, language = "en") {
  if (source.source === "json") {
    const v = String(source.field || "").split(".").reduce((o, k) => (o == null ? o : o[k.replace("{date}", date)]), JSON.parse(body));
    return evening(String(v ?? ""));
  }
  const day = dayPattern(date, language), found = new Set();
  for (const [table] of body.matchAll(/<table\b[\s\S]*?<\/table>/gi)) {
    const rows = (table.match(/<tr\b[\s\S]*?<\/tr>/gi) || []).map(cells);
    const head = rows.find((r) => r.some((c) => c.toLowerCase().includes(String(source.column).toLowerCase())));
    if (!head) continue;
    const column = head.findIndex((c) => c.toLowerCase().includes(String(source.column).toLowerCase()));
    for (const r of rows) if (r !== head && r.some((c) => day.test(c))) found.add(evening(r[column]));
  }
  return found.size === 1 ? [...found][0] : null; // two different times for one day: better none
}

// Cached 10 minutes after success, 60 seconds after a failure; one request at a time; at most 8 s per request
function createIshaTime(getSource) {
  let page = { body: null, at: 0, error: null }, busy = null, key = "", known = {};
  async function refresh(s) {
    if (page.at && Date.now() - page.at < (page.error ? 60e3 : 600e3)) return;
    await (busy ||= (async () => {
      const mine = key;
      let next;
      try {
        const r = await fetch(s.url, { headers: { "user-agent": "masjid-livestream" }, signal: AbortSignal.timeout(8e3) });
        if (!r.ok) throw new Error("website returned " + r.status);
        next = { body: await r.text(), at: Date.now(), error: null };
      } catch (e) { next = { ...page, at: Date.now(), error: String(e.message || e) }; }
      if (mine === key) page = next;
    })().finally(() => { busy = null; }));
  }
  const ready = () => { const s = getSource(); return s && ["table", "json"].includes(s.source) && !!s.url; };
  async function ishaTime(date) {
    if (!ready()) return { time: null, error: null };
    const { language, ...s } = getSource(), k = JSON.stringify([s, language]);
    if (k !== key) { key = k; page = { body: null, at: 0, error: null }; known = {}; busy = null; }
    await refresh(s);
    let t = null, error = page.error;
    try { t = page.body && find(s, page.body, date, language); } catch (e) { error = String(e.message || e); }
    if (t) known[date] = t; // a website moves on to the next month: a time once found is kept
    return { time: known[date] || null, error: known[date] ? null : error || "The website has no Isha time for this day yet" };
  }
  return { ready, ishaTime };
}

module.exports = { createIshaTime, find };
