let previousMilestoneDataLength;
let progressMiddleTextWidth = 0;

function drawProgressBar(totalRaised, adjustedTotalRaised, goal, staticGoal, heightOffset = 215) {
  const w = width * 0.65;
  const h = 22;
  const x = (width - w) / 2;
  const y = height - heightOffset;
  let p = constrain(adjustedTotalRaised / staticGoal, 0, 1);

  if (!staticGoal) { // no goal: only the amount
    textSize(MAIN_FONT_SIZE);
    strokeWeight(3);
    fill(...COLORS.yellow);
    textAlign(CENTER, BOTTOM);
    styledTotalWidth = progressMiddleTextWidth = 0;
    text(`${euroFormatter.format(Math.floor(totalRaised))}${MONEY_END()} ${label("fundRaised")}`, width / 2, y + 20);
    return;
  }

  const styledTotal = String(euroFormatter.format(Math.floor(totalRaised))) + MONEY_END()
  const styledTotalAdjusted = String(euroFormatter.format(Math.floor(adjustedTotalRaised))) + MONEY_END()
  const styledGoal = String(euroFormatter.format(Math.floor(goal))) + MONEY_END()

  fill(100,100,100,90);
  rect(x,y,w,h,12);

  textSize(MAIN_FONT_SIZE);

  if (CAMPAIGN.highlightMilestone) {
    
    const highlight = CAMPAIGN.milestoneHighlighted;
    const highlightProgress = String(euroFormatter.format(Math.floor(lerpedMilestoneProgress[highlight]))) + MONEY_END();
    let highlightTarget = styledGoal;

    
    milestoneData.forEach((m, i) => {
      if (m.label == highlight) {
        highlightTarget = String(euroFormatter.format(Math.floor(m.target))) + MONEY_END();
        p = constrain(lerpedMilestoneProgress[highlight] / m.target, 0, 1);
        return;
      }
    });
        drawProgressText(highlightProgress, highlightTarget, y); 
  } else {
      drawProgressText(styledTotal, styledGoal, y);

      milestoneData.forEach((m, i) => {
      if (!m.active) return;
      
       
      strokeWeight(0)

      const startValue = i === 0 ? 0 : milestoneData[i - 1].target_total;
      const endValue   = m.target_total;

      const startX = x + (startValue / staticGoal) * w;
      const endX   = x + (endValue   / staticGoal) * w;
      const widthX = endX - startX;

      // Completed milestone
      if (m.complete) {
        fill(COLORS.green);
        rect(startX, y, widthX, h, 12);
        return;
      } 

      // Backward fill (raised only)
      if (m.raised > 0 && !(m.complete)) {
        const raised = lerpedMilestoneProgress[m.label];
        const ratio = constrain(raised / m.target, 0, 1);
        const w = widthX * ratio;

        const col = lerpColor(
          color(COLORS.yellow),
          color(COLORS.green),
          ratio
        );

        const dynamicHeight = h * ratio;
        const dynamicY = y + 0.5 * h - 0.5 * h * ratio;

        fill(col);
        rect(startX , dynamicY, w, dynamicHeight, 12);
      }
    });

  }

  // Progress
  strokeWeight(0)
  fill(...COLORS.green);
  if (w*p < 24){
    const ratio = w*p / 24
    const dynamicHeight = h * ratio;
    const dynamicY = y + 0.5 * h - 0.5 * h * ratio;
    rect(x,dynamicY,w*p,dynamicHeight,12);
  } else {
    rect(x,y,w*p,h,12);
  }

  strokeWeight(2)
  fill(100,100,100,0);
  rect(x,y,w,h,12);
  

    textAlign(CENTER, TOP);
    fill(...COLORS.white);
    textSize(18);
    strokeWeight(2)
    if (CAMPAIGN.highlightMilestone) {
      const highlight = CAMPAIGN.milestoneHighlighted;
      resetMilestonesAnimationToIdle(false);
      drawSingleStaticMilestone(x, y, w, h, highlight);
      drawSingleMilestoneLabel(x, y, w, highlight);
    } else {
      const resetMilestones = (milestoneData.length != previousMilestoneDataLength);
      previousMilestoneDataLength = milestoneData.length;

      if (resetMilestones) {
        resetMilestonesAnimationToIdle(false);
      } else {
        if (milestoneData.length > 0) {
          drawStaticMilestones(x, y, w, h, totalRaised);
          updateMilestoneAnimation();
          drawAnimatedFocusDot(x, y, w, h);
        }
      }
    }

}

function drawProgressText(styledTotal, styledGoal, y) {
    // Measure text widths
  const middleText = ` ${label("fundRaised")} ${label("fundOf")} `;
  const leftText = styledTotal;
  const rightText = styledGoal;

  progressMiddleTextWidth = textWidth(middleText);
  styledTotalWidth = textWidth(styledTotal);
  const centerX = width / 2;
  const textY = y - 20;

  strokeWeight(3);
  // Middle (true center)
  fill(...COLORS.white);
  textAlign(CENTER, BOTTOM);
  text(middleText, centerX, textY);

  // Left amount (anchored right)
  fill(...COLORS.yellow);
  textAlign(RIGHT, BOTTOM);
  text(leftText, centerX - progressMiddleTextWidth / 2, textY);

  // Right amount (anchored left)
  fill(...COLORS.yellow);
  textAlign(LEFT, BOTTOM);
  text(rightText, centerX + progressMiddleTextWidth / 2, textY);
}
