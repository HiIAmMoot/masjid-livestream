let CTA_SOCIAL_BASE_X = 0;
let CTA_SOCIAL_BASE_Y = 0;

let fromKey;
let toKey;

let ctaState = "default_idle";
let stateStart = 0;

let socialKeys = []; // non-whatsapp enabled socials
let socialIndex = 0;

let activeSocialKey = SOCIAL_DEFAULT_KEY;

function initShareCTA() {
  socialKeys = Array.from(SOCIALS.keys()).filter(
    (k) => k !== SOCIAL_DEFAULT_KEY && SOCIALS.get(k).enabled
  );

  activeSocialKey = SOCIAL_DEFAULT_KEY;
  stateStart = millis();

  setQROpacity(SOCIAL_DEFAULT_KEY, 1);
  socialKeys.forEach((k) => setQROpacity(k, 0));
}

// Smaller until it fits in the panel
function fitSize(s, size) {
  textSize(size);
  while (size > 9 && textWidth(s) > CTA_PANEL_SIZE_X - 20) textSize(--size);
}

function updateShareCTA() {
  if (!SOCIALS.get(SOCIAL_DEFAULT_KEY).enabled) return; // no links
  const now = millis();

  CTA_SOCIAL_BASE_X = width - 260;
  CTA_SOCIAL_BASE_Y = height - 125 - 180;

  switch (ctaState) {
    case "default_idle":
      drawSocialCTACanvas(SOCIAL_DEFAULT_KEY, 1);

      setQRPosition(
        SOCIAL_DEFAULT_KEY,
        CTA_SOCIAL_BASE_X + QR_OFFSET_X_SOCIAL,
        CTA_SOCIAL_BASE_Y + QR_OFFSET_Y_SOCIAL
      );

      if (socialKeys.length > 0 && now - stateStart > SOCIAL_DEFAULT_IDLE_TIME) {
        socialIndex = 0;
        startSocialTransition(SOCIAL_DEFAULT_KEY, socialKeys[socialIndex]);
      }
      break;

    case "transition":
      animateSocialTransition(now);
      break;

    case "social_idle":
      drawSocialCTACanvas(activeSocialKey, 1);

      if (now - stateStart > SOCIAL_IDLE_TIME) {
        socialIndex++;

        if (socialIndex < socialKeys.length) {
          startSocialTransition(activeSocialKey, socialKeys[socialIndex]);
        } else {
          startSocialTransition(activeSocialKey, SOCIAL_DEFAULT_KEY);
        }
      }
      break;
  }
}

function startSocialTransition(from, to) {
  fromKey = from;
  toKey = to;

  ctaState = "transition";
  stateStart = millis();

  // prepare incoming QR
  const baseX = CTA_SOCIAL_BASE_X + QR_OFFSET_X_SOCIAL;
  const baseY = CTA_SOCIAL_BASE_Y + QR_OFFSET_Y_SOCIAL;

  setQRPosition(toKey, baseX, baseY + 12);
  setQROpacity(toKey, 0);
}

function animateSocialTransition(now) {
  const t = constrain((now - stateStart) / TRANSITION_TIME, 0, 1);
  const e = easeInOutCubic(t);

  // QR fade
  setQROpacity(fromKey, 1 - e);
  setQROpacity(toKey, e);

  // QR slide
  const baseX = CTA_SOCIAL_BASE_X + QR_OFFSET_X_SOCIAL;
  const baseY = CTA_SOCIAL_BASE_Y + QR_OFFSET_Y_SOCIAL;

  setQRPosition(toKey, baseX, baseY + (1 - e) * 12);

  // Canvas
  drawSocialCTACanvas(fromKey, 1 - e);
  drawSocialCTACanvas(toKey, e);

  if (t === 1) {
    setQROpacity(fromKey, 0);
    activeSocialKey = toKey;
    stateStart = now;

    ctaState = toKey === SOCIAL_DEFAULT_KEY ? "default_idle" : "social_idle";
  }
}

function drawSocialCTACanvas(key, alpha) {
  if (alpha <= 0) return;

  const data = SOCIALS.get(key);

  push();
  translate(CTA_SOCIAL_BASE_X, CTA_SOCIAL_BASE_Y);
  tint(255, 255 * alpha);

  // Background
  let bgColor = color(data.color);
  bgColor.setAlpha(220 * alpha);
  fill(bgColor);
  noStroke();
  rect(0, 0, CTA_PANEL_SIZE_X, CTA_PANEL_SIZE_Y, 12);

  // Logo

  let ctaText = label("connect");

  fill(255, 255 * alpha);
  fitSize(ctaText, 24);
  textAlign(CENTER, BOTTOM);
  text(ctaText, CTA_PANEL_SIZE_X / 2, 40);

  // Label
  fill(255, 255 * alpha);
  textSize(16);
  textAlign(CENTER, BOTTOM);
  text(data.label, CTA_PANEL_SIZE_X / 2, CTA_PANEL_SIZE_Y - 40);

  // Phone number OR handle
  fitSize(data.subtitle, 18);
  fill(240, 255 * alpha);
  text(data.subtitle, CTA_PANEL_SIZE_X / 2, CTA_PANEL_SIZE_Y - 14);

  pop();
}
