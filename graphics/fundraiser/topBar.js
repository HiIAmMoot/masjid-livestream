function drawTopBar() {
  fill(...COLORS.panelBg);
  rect(20,30,width-40,70,16);
  fill(...COLORS.yellow);
  textAlign(LEFT,CENTER);
  textSize(28);
  text(CAMPAIGN.title,40,65);
  textAlign(RIGHT,CENTER);
  if (CAMPAIGN.goal) text(`${label("fundGoal")}: ${euroFormatter.format(CAMPAIGN.goal)}${MONEY_END()}`, width-40,65);
}
