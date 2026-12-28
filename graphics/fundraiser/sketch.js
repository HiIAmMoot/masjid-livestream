// Draws the overlay, 30 times a second
let currentTotal = 0;
let currentAdjustedTotal = 0;
let currentGoal = 0;
let currentPerFounder = 0;
let deltas = [];

function setup() {
  createCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);
  textureMode(NORMAL);
  pixelDensity(1.5);
  frameRate(30);
  startData();
}

function draw() {
  clear();
  if (!ready) return;

  setupSocialQRDivs();
  setupPaymentQRDivs();

  textAlign(LEFT, BOTTOM);
  textFont(mainFont);
  textStyle(BOLD);
  stroke(...COLORS.panelBg);
  strokeWeight(3);
  fill(COLOR_TOTAL);

  [currentTotal, currentAdjustedTotal, currentGoal, currentPerFounder] = getAnimatedTotals();

  drawProgressBar(currentTotal, currentAdjustedTotal, currentGoal, CAMPAIGN.goal, 215);
  drawChallengePanels();

  strokeWeight(0);
  drawIBANPanel(115);
  updateShareCTA();
  updatePaymentCTA();
  drawTopBar();
  drawFoundersWidget();

  for (let i = deltas.length - 1; i >= 0; i--) {
    deltas[i].update();
    deltas[i].draw();
    if (deltas[i].isDead()) deltas.splice(i, 1);
  }
}
