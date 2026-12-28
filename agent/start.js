// Starts the graphics server, the agent and the listener, and restarts each one when it stops.
// Run by the scheduled task "Masjid livestream" at Windows logon (see install-autostart.ps1).
const { spawn } = require("child_process");
const fs = require("fs");
const net = require("net");
const path = require("path");
const masjid = require("../server/masjid");

const LOG_DIR = path.join(__dirname, "logs"), LOG = path.join(LOG_DIR, "start.log");
fs.mkdirSync(LOG_DIR, { recursive: true });
try { if (fs.statSync(LOG).size > 2e6) fs.renameSync(LOG, LOG + ".old"); } catch { /* no log yet */ }
const log = (m) => fs.appendFileSync(LOG, `${new Date().toLocaleString("sv-SE")} ${m}\n`);

const ROOT = path.join(__dirname, ".."), PYTHON = path.join(ROOT, "listener", "venv", "Scripts", "python.exe");
const PROGRAMS = [
  ["graphics", process.execPath, [path.join(ROOT, "server", "server.js")]],
  ["agent", process.execPath, [path.join(__dirname, "agent.js")]],
];
// Optional: hears which phase the jumuah is in and only reports it. Sleeps until T − 10 min on Friday.
const { mic } = masjid.config().listener;
if (mic && fs.existsSync(PYTHON)) PROGRAMS.push(["listener", PYTHON, ["-X", "utf8", path.join(ROOT, "listener", "listen.py")], { MIC: mic, AGENT_URL: `http://127.0.0.1:${process.env.AGENT_PORT || 8766}` }]);

// Optional: follows the recitation at Taraweeh for the verse bar. Asleep until an hour before Isha.
if (mic && fs.existsSync(path.join(ROOT, "quran", "node_modules", "@tilawa", "core"))) PROGRAMS.push(["quran", process.execPath, [path.join(ROOT, "quran", "listen.js")]]);

function run(name, program, args, env) {
  const p = spawn(program, args, { windowsHide: true, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, ...env } });
  log(`${name} started (pid ${p.pid})`);
  p.stderr.on("data", (d) => log(`${name}: ${String(d).trim()}`));
  p.on("error", (e) => log(`${name}: ${e.message}`));
  p.on("close", (code) => { log(`${name} stopped (code ${code}), restarting in 3 s`); setTimeout(() => run(name, program, args, env), 3000); });
}

// This port is only a lock: a second copy stops here, so the studio never gets every command twice.
net.createServer()
  .on("error", (e) => { log("not started: " + (e.code === "EADDRINUSE" ? "already running" : e.message)); process.exit(0); })
  .listen(Number(process.env.LOCK_PORT) || 8764, "127.0.0.1", () => { for (const p of PROGRAMS) run(...p); });
