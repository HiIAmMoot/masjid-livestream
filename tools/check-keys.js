// Refuses to let keys, private addresses or big media leave this PC. Runs before every push (tools/hooks/pre-push).
//   node tools/check-keys.js [repository]
// Looks at every file git knows, in the last commit and in the history. Names a file and a line, never the key itself.
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const keys = require("../server/keys");

const repo = path.resolve(process.argv[2] || path.join(__dirname, ".."));
const git = (...a) => execFileSync("git", ["-C", repo, ...a], { maxBuffer: 1e9 });

const PATTERNS = {
  "Google key": /AIza[\w-]{30,}/, "Google secret": /GOCSPX-[\w-]{20,}/, "Google token": /\bya29\.[\w-]{20,}|\b1\/\/0[\w-]{30,}/,
  "GitHub token": /\bgh[pousr]_\w{30,}|\bgithub_pat_\w{30,}/, "API key": /\bsk-[\w-]{30,}/, "private key": /-----BEGIN [A-Z ]*PRIVATE KEY/,
  "password in an address": /\w+:\/\/[^\s/:@"'`$]+:[^\s/@"'`$]+@/, "stream key": /\b[a-z0-9]{4}(-[a-z0-9]{4}){4}\b|\bFB-\d{10,}-\d/, "Google sheet": /spreadsheets\/d\/[\w-]{30,}/,
  "e-mail address": /\b[\w.+-]+@(?!example\.|users\.noreply\.github\.com)[\w-]+\.[a-z]{2,}\b/i,
};
const FORBIDDEN = /(^|\/)(\.env|keys\/|node_modules\/|venv\/)|token[^/]*\.json$|\.(vmix|gtzip|wav|mp3|m4a|mp4|mkv|pdf|log)$/i;

// The keys on this PC, also those of an older version (KEYS_ALSO=<file.env>;<file.json>): their values may be nowhere
const secrets = new Set(Object.entries(keys.env()).filter(([, v]) => v.length >= 8).map(([, v]) => v));
for (const f of [keys.TOKEN, ...(process.env.KEYS_ALSO || "").split(";").filter(Boolean)]) {
  if (!fs.existsSync(f)) continue;
  for (const m of fs.readFileSync(f, "utf8").matchAll(/[\w./+-]{16,}/g)) if (!/^https?|googleapis|^[\d.:TZ+-]+$|^[A-Z_]+$/.test(m[0])) secrets.add(m[0]);
}

// Names that may not be in the public package, one per line in keys/private-names.txt. A private copy may hold them: leave that file out there.
const NAMES = path.join(keys.DIR, "private-names.txt"), names = repo === path.resolve(__dirname, "..") && fs.existsSync(NAMES)
  ? fs.readFileSync(NAMES, "utf8").toLowerCase().split(/\r?\n/).map((s) => s.trim()).filter(Boolean) : [];

const found = [];
function check(name, data) {
  if (FORBIDDEN.test(name) && !name.endsWith(".env.example")) found.push(`${name}: does not belong in git`);
  if (data.length > 5e6) found.push(`${name}: larger than 5 MB`);
  const text = data.toString("latin1");
  for (const s of secrets) if (text.includes(s)) found.push(`${name}: holds one of the keys of this PC`);
  const lower = (name + "\n" + data.toString("utf8")).toLowerCase();
  if (names.some((n) => lower.includes(n))) found.push(`${name}: holds a name that has to stay private`);
  if (data.includes(0)) return; // a picture or font: only the exact keys
  text.split("\n").forEach((line, i) => { for (const [what, re] of Object.entries(PATTERNS)) if (re.test(line)) found.push(`${name}:${i + 1}: looks like a ${what}`); });
}

// every version of every file that a push could send
const seen = new Set();
for (const line of git("rev-list", "--objects", "--all").toString().split("\n")) {
  const [id, ...p] = line.split(" "), name = p.join(" ");
  if (!name || seen.has(id) || git("cat-file", "-t", id).toString().trim() !== "blob") continue;
  seen.add(id); check(name, git("cat-file", "blob", id));
}
const authors = new Set(git("log", "--all", "--format=%ae%n%ce").toString().split("\n").filter(Boolean));
for (const a of authors) if (!/@(users\.noreply\.github\.com|example\.org)$/.test(a)) found.push("a commit has a private e-mail address as author");

const log = git("log", "--all", "--format=%an%n%cn%n%B").toString().toLowerCase();
if (names.some((n) => log.includes(n))) found.push("a commit message or author holds a name that has to stay private");

if (found.length) { console.error("STOP, not safe to push:\n" + [...new Set(found)].join("\n")); process.exit(1); }
console.log(`Key check: ${seen.size} files, ${secrets.size} known keys, nothing found`);
