// Passwords and keys live in keys/ on the stream PC only: never in git, never on screen, never in a log.
const fs = require("fs");
const path = require("path");
const DIR = path.resolve(process.env.KEYS_DIR || path.join(__dirname, "..", "keys"));

// Read every time, so a key that is added later works without a restart
function env() {
  const out = {};
  try {
    for (const line of fs.readFileSync(path.join(DIR, ".env"), "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch { /* no keys yet */ }
  return out;
}
module.exports = { env, DIR, TOKEN: path.join(DIR, "youtube-token.json") };
