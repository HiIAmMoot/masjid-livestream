let challengeRenderList = [];

function getActiveChallenges(limit = 3) {
  return challengeData
    .filter(c => c.active && CAMPAIGN.showChallenges)
    .slice(0, limit);
}

function drawChallengePanels() {

  syncChallengeRenderList();
  updateChallengeAnimations();

  const startY = 200;
  const gap = 20;

  challengeRenderList.forEach((e, i) => {
    const y =
      startY +
      i * (CHALLENGE_PANEL_SIZE_y + gap);

    drawChallengePanel(e.data, e.x, y, i === 0);
  });
}

function drawChallengePanel(c, x, y, first) {
  if (!c) return;

  const w = CHALLENGE_PANEL_SIZE_X;
  const h = CHALLENGE_PANEL_SIZE_y;
  const p = c.target ? constrain(c.raised / c.target, 0, 1) : 0;

  if (first)
  {
    textAlign(CENTER, TOP);
    stroke(...COLORS.panelBg)
    strokeWeight(3)
    fill(...COLORS.yellow);
    textSize(36);
    text(label("fundActions").toUpperCase(), x + CHALLENGE_PANEL_SIZE_X/2 , y - 40);
    strokeWeight(0);
  }

  strokeWeight(0)

  fill(...COLORS.panelBg);
  rect(x,y,w,h,20);

  fill(...COLORS.yellow);
  textAlign(CENTER, TOP);
  textSize(18);

  for (let i = 0; i < 10; i++) {
    textSize(18 - i);
    const titleWidth = textWidth(c.title);
    if (titleWidth < CHALLENGE_PANEL_SIZE_X - 20) {
      text(c.title, x+w/2, y+16);
      break;
    }
  }
  

  fill(...COLORS.white);
  textSize(16);
  drawDescription(c.description, x + w/2, y + 46, w - 24);

  fill(255,255,255,40);
  if (c.target) rect(x+20,y+80,w-40,16,10);

  fill(...COLORS.yellow);
  rect(x+20,y+80,(w-40)*p,16,10);

  stroke(...COLORS.panelBg)
  strokeWeight(3)
  fill(...COLORS.white);
  
  textSize(16);
  text(c.target ? `${c.raised} / ${c.target}` : c.raised, x+w/2, y+80);
}

// One line, or two smaller ones
function drawDescription(s, x, y, w) {
  for (let size = 16; size > 12; size--) {
    textSize(size);
    if (textWidth(s) <= w) return text(s, x, y);
  }
  const words = s.split(" ");
  for (let size = 13; size > 8; size--) {
    textSize(size);
    let n = words.length;
    while (n > 1 && textWidth(words.slice(0, n).join(" ")) > w) n--;
    const rest = words.slice(n).join(" ");
    if (size === 9 || textWidth(rest) <= w) {
      text(words.slice(0, n).join(" "), x, y - 4);
      text(rest, x, y - 4 + size * 1.25);
      return;
    }
  }
}

function syncChallengeRenderList() {
  const challenges = getActiveChallenges();
  const active = challenges.filter(m => m.active);

  const activeIds = active.map(m => m.id); 
  // --- Add new (staggered) ---
  active.forEach((m, index) => {
    const exists = challengeRenderList.find(e => e.id === m.id);
    if (!exists) {
      challengeRenderList.push({
        id: m.id,
        data: m,
        x: -CHALLENGE_PANEL_SIZE_X,
        targetX: 20,
        state: "enter",
        delayFrames: index * 8,
        delayCounter: 0
      });
    } else {
      exists.id = m.id;
      exists.data = m;
      exists.delayFrames = index * 8;
    }
  });

  // --- Mark removed ---
  challengeRenderList.forEach(e => {
    if (!activeIds.includes(e.id) && e.state !== "exit") {
      e.state = "exit";
      e.targetX = -CHALLENGE_PANEL_SIZE_X;
      e.delayFrames = 0;
      e.delayCounter = 0;
    }
  });
}

function updateChallengeAnimations() {
  challengeRenderList.forEach(e => {

    // Wait for stagger delay
    if (e.state === "enter" && e.delayCounter < e.delayFrames) {
      e.delayCounter++;
      return;
    }

    e.x = lerp(e.x, e.targetX, 0.24);

    // Enter finished
    if (e.state === "enter" && abs(e.x - e.targetX) < 1) {
      e.state = "idle";
    }

    // Exit cleanup
    if (e.state === "exit" && e.x < -CHALLENGE_PANEL_SIZE_X + 5) {
      e._remove = true;
    }
  });

  challengeRenderList = challengeRenderList.filter(e => !e._remove);
}
