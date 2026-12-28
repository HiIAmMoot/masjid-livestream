// The YouTube title of a Friday (PLAN.md, section 4). Pure: no files, no network.
//   Friday sermon | Speaker | Topic | الموضوع
// content = { titleNl, titleAr, speakerNl, showTitle, date: "2026-12-25" }
// Returns { title, full }: title fits on YouTube; full is the title before
// shortening (the same text when nothing had to be shortened).

const MAX = 100; // YouTube's limit, counted in UTF-16 units (the strictest way to count)

// YouTube refuses < and >
const clean = (s) => String(s || "").toWellFormed().replace(/[<>]/g, "").replace(/[\s\p{Cc}]+/gu, " ").trim();

// Cut at a word where possible, never in the middle of a character
function cut(s) {
  if (s.length <= MAX) return s;
  let out = "";
  for (const c of s) { if (out.length + c.length > MAX - 1) break; out += c; }
  const space = out.lastIndexOf(" ");
  if (s[out.length] !== " " && space > MAX * 0.7) out = out.slice(0, space);
  return out.replace(/[\s|]+$/, "") + "…";
}

function createYoutubeTitle({ labels, language }) {
const starts = Object.keys(labels).filter((k) => k.endsWith("Kicker")).map((k) => clean(labels[k][0]) + " | ");

function youtubeTitle(content) {
  const join = (...parts) => [clean(labels[content.kind + "Kicker"][0]), content.night && `${labels.night[0]} ${content.night}`, ...parts].filter(Boolean).join(" | ");
  const speaker = clean(content.speakerNl);
  const nl = content.showTitle ? clean(content.titleNl) : "";
  const ar = content.showTitle ? clean(content.titleAr) : "";
  if (!nl && !ar) {
    const date = new Date(content.date + "T12:00:00").toLocaleDateString(language, { day: "numeric", month: "long", year: "numeric" });
    const title = cut(join(speaker, date));
    return { title, full: title };
  }
  const full = join(speaker, nl, ar);
  // Too long: Arabic only, else Dutch only, else the title cut off with an ellipsis
  const whole = [full, ar && join(speaker, ar), nl && join(speaker, nl)].find((t) => t && t.length <= MAX);
  return { title: whole || cut(join(speaker, ar || nl)), full };
}

// The description with the full title as its first line. A full title that was
// put there earlier (first line, too long to be a real title) is replaced.
function withFullTitle(description, full) {
  const text = description || "";
  const [first, ...rest] = text.split("\n");
  if (first.trim() === full) return text;
  const old = starts.some((s) => first.startsWith(s)) && first.trim().length > MAX;
  const out = old ? [full, ...rest].join("\n") : text ? `${full}\n\n${text}` : full;
  // YouTube allows 5000 bytes; the title matters more than this line
  return Buffer.byteLength(out) > 5000 ? text : out;
}

return { youtubeTitle, withFullTitle };
}

module.exports = { createYoutubeTitle, MAX };
