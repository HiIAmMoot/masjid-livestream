// The panels with the bank account and the donate code
function drawIBANPanel(heightOffset = 115) {
  if (!CAMPAIGN.iban) return;
  const w = width * 0.7;
  const h = 90;
  const x = (width - w) / 2;
  const y = height - heightOffset;

  fill(...COLORS.panelBg);
  rect(x,y,w,h,18);

  fill(...COLORS.yellow);
  textAlign(CENTER, CENTER);
  textSize(26);
  text(label("fundDonate"), width/2, y+26);

  fill(...COLORS.white);
  textSize(32);
  text(CAMPAIGN.iban, width/2, y+60);
}

function updatePaymentCTA() {
  const donate = PAYMENTS.get("donatie"), x = 20, y = height - 125 - 180;
  setQROpacity("donatie", donate.enabled ? 1 : 0);
  if (!donate.enabled) return;
  setQRPosition("donatie", x + QR_OFFSET_X_PAYMENT, y + QR_OFFSET_Y_PAYMENT);

  noStroke();
  fill(...COLORS.panelBg);
  rect(x, y, CTA_PANEL_SIZE_X, CTA_PANEL_SIZE_Y, 12);
  textAlign(CENTER, BOTTOM);
  fill(...COLORS.yellow);
  fitSize(label("fundPay"), 24);
  text(label("fundPay"), x + CTA_PANEL_SIZE_X / 2, y + 40);
  fill(...COLORS.white);
  fitSize(donate.subtitle, 16);
  text(donate.subtitle, x + CTA_PANEL_SIZE_X / 2, y + CTA_PANEL_SIZE_Y - 12);
}
function initPaymentCTA() {}
