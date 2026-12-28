function drawFoundersWidget() {

  if (!CAMPAIGN.showFounders) return;

  if (currentPerFounder < 0) return;

  const x = 20;
  const y = 620;
  const w = CTA_PANEL_SIZE_X;
  const h = 135;

  fill(...COLORS.panelBg);
  rect(x, y, w, h, 20);

  // Title
  fill(...COLORS.yellow);
  textAlign(CENTER, TOP);
  textSize(22);
  text(label("fundSponsors"), x + w / 2, y + 12);

  // Founders count
  fill(...COLORS.white);
  textSize(16);
  text(
    CAMPAIGN.targetFounders ? `${CAMPAIGN.founders} ${label("fundOf")} ${CAMPAIGN.targetFounders}` : CAMPAIGN.founders,
    x + w / 2,
    y + 44
  );

  // Divider
  stroke(255, 255, 255, 40);
  line(x + 40, y + 66, x + w - 40, y + 66);
  noStroke();

  // Per-founder amount
  fill(...COLORS.yellow);
  textSize(32);
  text(
    `${euroFormatter.format(max(0, currentPerFounder))}${MONEY_END()}`,
    x + w / 2,
    y + 70
  );

  fill(...COLORS.white);
  textSize(14);
  text(
    label("fundPerSponsor"),
    x + w / 2,
    y + 108
  );
}
