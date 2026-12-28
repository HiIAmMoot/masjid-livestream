// Numbers from /api/fundraiser (dashboard or Google Sheet), looks and links from masjid.json.
//   ?demo          made-up numbers that rise by themselves
//   ?data=<json>   these numbers (tests)
//   ?static        no counting (screenshots)
let ready = false;
let milestoneData = [];
let oldMilestoneData = [];
let lerpedMilestoneProgress = {};
let challengeData = [];

// "https://www.example.org/give/" -> "example.org/give"
const shortLink = (url) => { try { const u = new URL(url); return u.hostname.replace(/^www\./, "") + u.pathname.replace(/\/+$/, ""); } catch { return ""; } };

function useNumbers(d) {
  const highlight = !!d.focus;
  oldMilestoneData = milestoneData;
  let first = true;
  milestoneData = d.milestones.map((m) => {
    const now = !m.complete && first;
    if (now) first = false;
    // what the milestone of now has is already in the bar
    return { label: m.label, target: m.target, target_total: m.at, raised: now && !highlight ? 0 : m.raised, complete: m.complete, active: true };
  });
  // three at a time; a finished one makes room for the next
  challengeData = d.actions.map((a) => ({ id: a.id, title: a.title, description: a.text, raised: a.count, target: a.target, complete: a.complete, active: true }))
    .sort((a, b) => a.complete - b.complete);
  Object.assign(CAMPAIGN, { title: d.title || MASJID.name, goal: d.goal, raised: d.raised, raisedAdjusted: d.bar, iban: d.iban, highlightMilestone: highlight, milestoneHighlighted: d.focus || "",
    showFounders: !!d.sponsors, founders: d.sponsors ? d.sponsors.count : 0, targetFounders: d.sponsors ? d.sponsors.target : 0, toPayPerFounder: d.sponsors ? d.sponsors.amount : 0 });
  Object.assign(PAYMENTS.get("donatie"), { enabled: !!d.donateUrl, link: d.donateUrl, subtitle: shortLink(d.donateUrl) });
  acceptTotal(CAMPAIGN.raised, CAMPAIGN.raisedAdjusted, CAMPAIGN.goal, CAMPAIGN.toPayPerFounder);
  generatePaymentQRCodes();
  ready = true;
}

// ---------- looks ----------
let looksUsed = null, linksUsed = null;
function applyLooks(m) {
  window.MASJID = m;
  const { colors, fonts } = m.looks, rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const put = (list, hex) => list.splice(0, 3, ...rgb(hex)); // a fourth number (transparency) stays
  put(COLORS.panelBg, colors.main);
  put(COLORS.green, colors.action);
  put(COLORS.yellow, colors.accent);
  put(COLOR_TOTAL, colors.accent);
  put(COLOR_DELTA, colors.action);
  mainFont = fonts.text;
  document.fonts.load(`bold 36px "${mainFont}"`).catch(() => {});

  const emblem = "/assets/emblem?v=" + m.version, donate = PAYMENTS.get("donatie");
  const looks = colors.accent + emblem;
  Object.assign(donate, { color: colors.accent, logo: emblem });
  if (looks !== looksUsed && qrMap.donatie) qrMap.donatie.update({ image: emblem, dotsOptions: { color: colors.accent } });
  looksUsed = looks;

  SOCIALS.get("whatsapp").color = SOCIALS.get("website").color = colors.main;
  SOCIALS.get("website").logo = emblem;
  const links = JSON.stringify([m.links, emblem]);
  if (links === linksUsed) return;
  linksUsed = links;
  for (const s of SOCIALS.values()) {
    const link = m.links[s.key] || "";
    Object.assign(s, { link, enabled: !!link, subtitle: s.key === "whatsapp" ? "" : s.key === "website" ? shortLink(link) : "@" + shortLink(link).split("/").pop() });
    if (qrDivs[s.key]) qrDivs[s.key].remove();
    delete qrDivs[s.key]; delete qrMap[s.key]; delete cachedLinks[s.key];
  }
  SOCIAL_DEFAULT_KEY = ([...SOCIALS.values()].find((s) => s.enabled) || { key: "whatsapp" }).key;
  ctaState = "default_idle";
  generateSocialQRCodes();
}

// The Looks page shows a change here before it is saved
let draft = false;
addEventListener("message", (e) => {
  if (e.origin !== location.origin || !e.data || e.data.type !== "looks") return;
  draft = true;
  applyLooks(e.data.masjid);
});

// ---------- asking ----------
const getJson = async (url) => { const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(r.status); return r.json(); };

// Never stops, and keeps the last good numbers
async function poll() {
  try { const d = await getJson("/api/fundraiser"); if (!d.error || d.goal || d.raised) useNumbers(d); } catch { }
  if (!draft) try { const m = await getJson("/api/looks"); if (m.version !== MASJID.version) applyLooks(m); } catch { }
  setTimeout(poll, POLL_INTERVAL);
}

function demo() {
  const nl = MASJID.language === "nl", d = { title: nl ? "Samen voor onze moskee" : "Together for our masjid", goal: 250000, raised: 87450, bar: 87450, iban: "NL00 BANK 0123 4567 89", donateUrl: "https://example.org/donate", focus: null,
    milestones: [[nl ? "Dak" : "Roof", 60000, 60000], [nl ? "Verwarming" : "Heating", 50000, 110000], [nl ? "Wasruimte" : "Wudu area", 140000, 250000]].map(([label, target, at]) => ({ label, target, at, raised: 0, complete: at <= 87450 })),
    actions: [[nl ? "Koop een tegel" : "Buy a tile", nl ? "€ 50 per tegel" : "50 per tile", 212, 500], [nl ? "Maandelijkse gift" : "Monthly gift", nl ? "Steun elke maand" : "Support every month", 41, 100]].map(([title, text, count, target], i) => ({ id: "d" + i, title, text, count, target, complete: false })),
    sponsors: { count: 128, target: 500, amount: 1500 } };
  useNumbers(d);
  if (!PARAMS.has("static")) setInterval(() => { const n = random([50, 100, 250, 1000]); d.raised += n; d.bar += n; useNumbers(d); }, 6000);
}

function startData() {
  applyLooks(MASJID);
  if (PARAMS.has("data")) return useNumbers(JSON.parse(PARAMS.get("data")));
  if (PARAMS.has("demo")) return demo();
  poll();
}
