// YouTube link. The channel owner logs in once in the browser; after that the
// refresh token gives access without logging in again.
//   node server/youtube.js check   is the OAuth client in keys/.env valid?
//   node server/youtube.js login   log in (opens the browser)
//   node server/youtube.js status  which channel, which planned broadcasts (reads only)
// Needs YT_CLIENT_ID and YT_CLIENT_SECRET in keys/.env. The token is kept in
// keys/youtube-token.json: never in git, never printed.
// Tests: YT_API_BASE=http://127.0.0.1:<port>/youtube/v3 talks to a fake server,
// with a dummy token (no token file, no Google).
const crypto = require("crypto");
const fs = require("fs");
const keys = require("./keys");
const http = require("http");
const path = require("path");
const { spawn } = require("child_process");

const TOKEN_FILE = keys.TOKEN;
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/youtube";
const GOOGLE_API = "https://www.googleapis.com/youtube/v3";
const API_BASE = (process.env.YT_API_BASE || GOOGLE_API).replace(/\/+$/, "");
const FAKE = new URL(API_BASE).hostname === "127.0.0.1";
// The real token never goes to any other address
if (!FAKE && API_BASE !== GOOGLE_API) throw new Error("YT_API_BASE may only point to 127.0.0.1");

function client() {
  const env = keys.env();
  if (!env.YT_CLIENT_ID || !env.YT_CLIENT_SECRET) throw new Error("YT_CLIENT_ID or YT_CLIENT_SECRET is missing in keys/.env");
  return { client_id: env.YT_CLIENT_ID, client_secret: env.YT_CLIENT_SECRET };
}

async function token(params) {
  const r = await fetch(TOKEN_URL, { method: "POST", body: new URLSearchParams({ ...client(), ...params }), signal: AbortSignal.timeout(20e3) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(`Google: ${j.error || r.status} ${j.error_description || ""}`.trim()), { code: j.error });
  return j;
}

let access = null;
async function accessToken() {
  if (FAKE) return "test";
  if (access && access.until > Date.now()) return access.value;
  if (!fs.existsSync(TOKEN_FILE)) throw new Error("Not logged in yet: node server/youtube.js login");
  let refresh_token;
  // Own message: the one from JSON.parse quotes the file
  try { ({ refresh_token } = JSON.parse(fs.readFileSync(TOKEN_FILE, "utf8"))); } catch { throw new Error("Log in again: node server/youtube.js login"); }
  const j = await token({ grant_type: "refresh_token", refresh_token });
  access = { value: j.access_token, until: Date.now() + (j.expires_in - 60) * 1e3 };
  return access.value;
}

// Without body: GET. With body: PUT (changes something on YouTube), or POST/DELETE when asked for.
async function api(resource, query, body, method) {
  const headers = { authorization: `Bearer ${await accessToken()}` };
  if (body) headers["content-type"] = "application/json; charset=utf-8";
  let r;
  try {
    r = await fetch(`${API_BASE}/${resource}?${new URLSearchParams(query)}`, {
      method: method || (body ? "PUT" : "GET"), headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20e3),
    });
  } catch { throw new Error("YouTube is not reachable"); }
  const j = await r.json().catch(() => ({}));
  // Google puts HTML links in some messages
  if (!r.ok) throw new Error("YouTube: " + String((j.error && j.error.message) || r.status).replace(/<[^>]+>/g, ""));
  return j;
}

async function check() {
  // A made-up code: Google answers invalid_grant when the client itself is right.
  try { await token({ grant_type: "authorization_code", code: "x", redirect_uri: "http://127.0.0.1", code_verifier: "x".repeat(43) }); }
  catch (e) {
    if (e.code === "invalid_grant") return console.log("OAuth client is valid");
    throw e;
  }
}

function login() {
  const c = client();
  const verifier = crypto.randomBytes(48).toString("base64url");
  const state = crypto.randomBytes(16).toString("hex");
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      const u = new URL(req.url, "http://127.0.0.1");
      if (u.pathname !== "/" || u.searchParams.get("state") !== state) { res.writeHead(404); return res.end(); }
      const say = (text) => { res.writeHead(200, { "content-type": "text/html; charset=utf-8", connection: "close" }); res.end(`<meta charset="utf-8"><p style="font:22px sans-serif;margin:3em">${text}</p>`); };
      try {
        if (!u.searchParams.get("code")) throw new Error("Login cancelled");
        const j = await token({ grant_type: "authorization_code", code: u.searchParams.get("code"), redirect_uri: redirect, code_verifier: verifier });
        if (!j.refresh_token) throw new Error("Google gave no lasting access; try again");
        if (!String(j.scope).split(" ").includes(SCOPE)) throw new Error("The YouTube checkbox was not ticked; try again");
        fs.mkdirSync(keys.DIR, { recursive: true });
        fs.writeFileSync(TOKEN_FILE, JSON.stringify({ refresh_token: j.refresh_token, saved: new Date().toISOString() }));
        say("Done. You can close this window.");
        done(resolve);
      } catch (e) { say("Failed. Check the terminal."); done(() => reject(e)); }
    });
    const timer = setTimeout(() => done(() => reject(new Error("No login within 10 minutes"))), 600e3);
    const done = (next) => { clearTimeout(timer); server.close(); next(); };
    let redirect;
    server.listen(0, "127.0.0.1", () => {
      redirect = `http://127.0.0.1:${server.address().port}`;
      const url = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
        client_id: c.client_id, redirect_uri: redirect, response_type: "code", scope: SCOPE, state,
        access_type: "offline", prompt: "consent select_account",
        code_challenge: crypto.createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
      });
      console.log("The browser opens. Log in and pick the mosque's channel.\nNothing opens? Open this yourself:\n" + url);
      spawn("rundll32", ["url.dll,FileProtocolHandler", url], { stdio: "ignore", detached: true }).unref();
    });
  });
}

async function status() {
  const ch = await api("channels", { part: "snippet", mine: "true" });
  console.log("Channel: " + ((ch.items || []).map((c) => c.snippet.title).join(", ") || "none"));
  const b = await api("liveBroadcasts", { part: "snippet,status", broadcastStatus: "upcoming", maxResults: "10" });
  console.log(`Planned broadcasts: ${(b.items || []).length}`);
  for (const x of b.items || []) console.log(`- ${x.snippet.title} | ${x.snippet.scheduledStartTime || "no time"} | ${x.status.privacyStatus}`);
}

module.exports = { api, accessToken };
if (require.main === module) {
  const run = { check, login: () => login().then(status), status }[process.argv[2]];
  if (!run) { console.log("Usage: node server/youtube.js check | login | status"); process.exitCode = 1; }
  else run().catch((e) => { console.error(e.message); process.exitCode = 1; });
}
