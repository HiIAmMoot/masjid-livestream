// Sizes, times, colours and links of the donation overlay
const PARAMS = new URLSearchParams(location.search);

const CANVAS_WIDTH = 1920;
const CANVAS_HEIGHT = 1080;

const POLL_INTERVAL = 3000;
const ANIM_DURATION = PARAMS.has("static") ? 1 : 500;
const MAIN_FONT_SIZE = 36;
const DELTA_FONT_SIZE = 10;

// Filled from the looks of the masjid (applyLooks)
const COLOR_TOTAL = [0, 0, 0];
const COLOR_DELTA = [0, 0, 0];
const COLORS = { green: [0, 0, 0], yellow: [0, 0, 0], panelBg: [0, 0, 0, 220], white: [255, 255, 255] };
let mainFont = "Fustat";

let CAMPAIGN = { title: "", goal: 0, raised: 0, raisedAdjusted: 0, iban: "", highlightMilestone: false, milestoneHighlighted: "",
  founders: 0, targetFounders: 0, toPayPerFounder: 0, showFounders: false, showChallenges: true };

const QR_SIZE_SOCIAL = 180;
const QR_SIZE_PAYMENT = 200;
const CTA_PANEL_SIZE_X = 240;
const CTA_PANEL_SIZE_Y = 280;
const CHALLENGE_PANEL_SIZE_X = 240;
const CHALLENGE_PANEL_SIZE_y = 120;
const QR_OFFSET_X_SOCIAL = CTA_PANEL_SIZE_X / 2 - QR_SIZE_SOCIAL / 2;
const QR_OFFSET_Y_SOCIAL = 40;
const QR_OFFSET_X_PAYMENT = CTA_PANEL_SIZE_X / 2 - QR_SIZE_PAYMENT / 2;
const QR_OFFSET_Y_PAYMENT = 40;

// in frames, 30 a second
const MILESTONE_IDLE_WAIT = 300;
const MILESTONE_HOLD_DURATION = 150;
const MILESTONE_MOVE_DURATION = 60;
// in milliseconds
const SOCIAL_DEFAULT_IDLE_TIME = 300000;
const SOCIAL_IDLE_TIME = 5000;
const TRANSITION_TIME = 400;

const PAYMENTS = new Map([["donatie", { key: "donatie", enabled: false, link: "", logo: "", subtitle: "", color: "#ffffff" }]]);

const svg = (s) => "data:image/svg+xml," + encodeURIComponent(s);
const social = (key, name, color, logo) => [key, { key, label: name, enabled: false, link: "", logo, subtitle: "", color }];
const SOCIALS = new Map([
  social("whatsapp", "WhatsApp", "#000000", svg(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24"><circle cx="12" cy="11.6" r="9.6" fill="#25D366"/><path d="M2.6 21.4l1.5-5 3.6 3.4z" fill="#25D366"/><path fill="#fff" d="M8.6 6.7c.3 0 .5 0 .7.5l.9 2.2c.1.2.1.4 0 .6l-.5.7c-.2.2-.2.4 0 .7.7 1.2 1.7 2.1 2.9 2.8.3.2.5.1.7-.1l.6-.7c.2-.2.4-.3.7-.2l2.1 1c.3.1.4.3.4.5 0 .9-.6 1.9-1.6 2.1-1 .2-2.6-.1-4.6-1.6-2-1.5-3.4-3.5-3.7-4.9-.3-1.4.4-2.4.9-2.9.2-.2.3-.4.7-.5z"/></svg>`)),
  social("instagram", "Instagram", "#d62976", svg(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24"><defs><linearGradient id="ig" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#FEC053"/><stop offset=".45" stop-color="#F2203E"/><stop offset=".75" stop-color="#B729A8"/><stop offset="1" stop-color="#5342D6"/></linearGradient></defs><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="url(#ig)"/><rect x="5.6" y="5.6" width="12.8" height="12.8" rx="3.8" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="16.3" cy="7.7" r="1.05" fill="#fff"/></svg>`)),
  social("facebook", "Facebook", "#1877F2", svg(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="#1877F2"/><path fill="#fff" d="M13.4 22.4v-7.6h2.5l.4-3h-2.9V9.9c0-.9.3-1.5 1.5-1.5h1.5V5.7c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.4H8v3h2.5v7.4z"/></svg>`)),
  social("website", "Website", "#000000", ""),
]);
let SOCIAL_DEFAULT_KEY = "whatsapp"; // the first one that has a link
