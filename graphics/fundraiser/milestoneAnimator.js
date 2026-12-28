let msCurrentIndex;
let msFuturePath = [];
let msPastPath = [];
let msActivePath = [];
let msPlayFutureNext = true;

let msPrevIndex = 0;
let msPathIndex = 0;
let msMoveProgress = 1;

let msIdleTimer = 0;
let msPlaying = false;

// keeps a long name between the two code panels
function inside(x, name) {
  const half = textWidth(name) / 2;
  return constrain(x, 280 + half, width - 280 - half);
}

function getNextMilestone() {
  return milestoneData.find(m => CAMPAIGN.raisedAdjusted + m.raised < m.target_total);
}

function getCurrentMilestoneIndex() {
  const idx = milestoneData.findIndex(m => !m.complete);
  return idx === -1 ? milestoneData.length - 1 : idx;
}

function buildPaths() {
  msFuturePath = [];
  msPastPath = [];

  msFuturePath.push(msCurrentIndex);
  for (let i = msCurrentIndex; i < milestoneData.length; i++) {
    msFuturePath.push(i);
  }
  msFuturePath.push(msCurrentIndex);

  msPastPath.push(msCurrentIndex)
  for (let i = msCurrentIndex; i >= 0; i--) {
    msPastPath.push(i);
  }
  msPastPath.push(msCurrentIndex)
}

function resetMilestonesAnimationToIdle(softreset = true) {
  msPlaying = false;
  msIdleTimer = 0;
  msPathIndex = 0;
  msPrevIndex = 0;
  msMoveProgress = 1;

  if (softreset) return;

  msFuturePath = [];
  msPastPath = [];
  msActivePath = [];
  msPlayFutureNext = true;
}

function updateMilestoneAnimation() {
  msCurrentIndex = getCurrentMilestoneIndex();
  buildPaths();

    if (!msPlaying) {
    msIdleTimer++;
    if (msIdleTimer < MILESTONE_IDLE_WAIT) {
        return;
    } 
    // Pick which path to play
    if (msPlayFutureNext && msFuturePath.length > 1) {
      msActivePath = msFuturePath;
    } else if (!msPlayFutureNext && msPastPath.length > 1) {
      msActivePath = msPastPath;
    } else if (msFuturePath.length > 1) {
      msActivePath = msFuturePath;
    } else if (msPastPath.length > 1) {
      msActivePath = msPastPath;
    } else {
      return; // nothing to animate
    }

    msPlayFutureNext = !msPlayFutureNext;
    msPlaying = true;
    msPathIndex = 0;
    msPrevIndex = 0;
    msMoveProgress = 0;
    msIdleTimer = 0;
    return;
  }

    if (msMoveProgress < 1) {
    msMoveProgress += 1 / MILESTONE_MOVE_DURATION;
    return;
  }

      msIdleTimer++;
    if (msIdleTimer < MILESTONE_HOLD_DURATION) {
        return
    };
    msIdleTimer = 0;

  
    msPrevIndex = msPathIndex;  
  msPathIndex++;

  if (msPathIndex >= msActivePath.length) {
    resetMilestonesAnimationToIdle();
    return;
  }

  msMoveProgress = 0;
}

function getAnimatedDotPosition(barX, barWidth) {

    try {
        let from = milestoneData[msCurrentIndex];
        let to = milestoneData[msCurrentIndex];

        if (msActivePath.length > 0) {
            from = milestoneData[msActivePath[msPrevIndex]];
            to = milestoneData[msActivePath[msPathIndex]];
        }

        const x1 = Math.max(Math.min(map(from.target_total, 0, CAMPAIGN.goal, barX, barX + barWidth), barX + barWidth - 12), barX + 12);
        const x2 = Math.max(Math.min(map(to.target_total, 0, CAMPAIGN.goal, barX, barX + barWidth), barX + barWidth - 12), barX + 12);

        const x = lerp(x1, x2, easeInOutCubic(msMoveProgress));
        return x;
    } catch (e) {
        console.log(e);
        resetMilestonesAnimationToIdle(false);
        return 0;
    }

}

function drawStaticMilestones(x, y, barWidth, barHeight) {
  noStroke();
  milestoneData.forEach((m, i) => {

  

    const px = Math.max(Math.min(map(m.target_total, 0, CAMPAIGN.goal, x, x + barWidth), x + barWidth - 12), x + 12);
    
    if (m.complete) {
      fill(...COLORS.yellow);
    } else if (i === getCurrentMilestoneIndex()) {
      fill(...COLORS.white);
    } else {
      fill(240, 240, 240, 240);
    }

    ellipse(px, y + barHeight / 2, 8, 8);
  });
}

function drawSingleStaticMilestone(x, y, barWidth, barHeight, label) {
  noStroke();
  milestoneData.forEach((m, i) => {

    if (label != m.label) return;

    const px = x + barWidth / 2;
    fill(...COLORS.yellow);

    ellipse(px, y + barHeight / 2, 8, 8);
  });
}

function drawAnimatedFocusDot(barX, barY, barWidth, barHeight) {

  const x = getAnimatedDotPosition(barX, barWidth);

  let pulse = 1 + sin(frameCount * 0.1) * 0.2;

  if (!msPlaying) {
    pulse = 1.1
  }

  let size = 14 * pulse;

  fill(...COLORS.yellow);
  noStroke();
  ellipse(x, barY + barHeight / 2, size, size);

  drawAnimatedMilestoneLabel(x, barY);
}

function drawAnimatedMilestoneLabel(x, y) {
  let target = milestoneData[msCurrentIndex];

  if (msActivePath.length > 0) {
    if (msMoveProgress > 0.5) {
        target = milestoneData[msActivePath[msPathIndex]];
    } else {
        target = milestoneData[msActivePath[msPrevIndex]];
    }
    
  }

  if (!target) return;

  stroke(...COLORS.panelBg)
  strokeWeight(2)
  textAlign(CENTER, TOP);
  fill(...COLORS.white);
  textSize(18);
  text(String(euroFormatter.format(Math.floor(target.target_total))) + MONEY_END() + "\n" + target.label, inside(x, target.label), y + 32);
  strokeWeight(0);
}

function drawSingleMilestoneLabel(x, y, barWidth, label) {
    milestoneData.forEach((m, i) => {

    if (label != m.label) return;
    stroke(...COLORS.panelBg)
    strokeWeight(2)
    textAlign(CENTER, TOP);
    fill(...COLORS.white);
    textSize(18);
    text(String(euroFormatter.format(Math.floor(m.target))) + MONEY_END() + "\n" + label, x + barWidth / 2, y + 32);
    noStroke();
  });
}
