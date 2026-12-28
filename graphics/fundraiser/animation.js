let startTotal = 0;
let targetTotal = 0;

let startAdjustedTotal = 0;
let targetAdjustedTotal = 0;

let startGoal = 0;
let targetGoal = 0;

let startPerFounder = 0;
let targetPerFounder = 0;

let animStartTime = 0;

function acceptTotal(newTotal, newAdjustedTotal, newGoal, newPerFounder) {
  let delta = newTotal - targetTotal;
  if (startTotal > 0) {
    if (delta > 0) {
      spawnDelta(Math.floor(delta));
    }
  }
  startTotal = currentTotal;
  targetTotal = newTotal;

  delta = newAdjustedTotal - targetAdjustedTotal;
  startAdjustedTotal = currentAdjustedTotal;
  targetAdjustedTotal = newAdjustedTotal;

  delta = newGoal - targetGoal;
  startGoal = currentGoal;
  targetGoal = newGoal;

  delta = newPerFounder - targetPerFounder;
  startPerFounder = currentPerFounder;
  targetPerFounder = newPerFounder;

  animStartTime = millis();
}

function getAnimatedTotals() {
  const t = (millis() - animStartTime) / ANIM_DURATION;
  const eased = easeOutCubic(clamp01(t));
  const lerpedTotal = lerp(startTotal, targetTotal, eased);
  const lerpedAdjustedTotal = lerp(startAdjustedTotal, targetAdjustedTotal, eased);
  const lerpedGoal = lerp(startGoal, targetGoal, eased);
  const lerpedPerFounder = lerp(startPerFounder, targetPerFounder, eased);

  milestoneData.forEach((m, i) => {
    const startRaised = (oldMilestoneData[i] || m).raised;
    const targetRaised = m.raised;

    const lerpedRaised = lerp(startRaised, targetRaised, eased)

    lerpedMilestoneProgress[m.label] = lerpedRaised;
  });

  return [lerpedTotal, lerpedAdjustedTotal, lerpedGoal, lerpedPerFounder];
}
