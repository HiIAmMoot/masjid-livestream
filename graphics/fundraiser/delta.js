class Delta {
  constructor(amount, x, y, tier) {
    this.amount = amount;
    this.pos = createVector(x, y);
    this.vel = createVector(
      random(1.0, 1.8) * tier * 1.5,
      random(-1.4, -2.0) * tier * 1.5
    );
    this.life = 0;
    this.maxLife = 30 + tier * 10;
    this.tier = tier;
  }

  update() {
    this.pos.add(this.vel);
    this.life++;
  }

  draw() {
    const alpha = map(this.life, 0, this.maxLife, 255, 0);
    textSize(DELTA_FONT_SIZE * Math.max(2,this.tier));
    strokeWeight(2 * this.tier)
    stroke(COLOR_DELTA[0], COLOR_DELTA[1], COLOR_DELTA[2], alpha)
    fill(COLOR_TOTAL[0], COLOR_TOTAL[1], COLOR_TOTAL[2], alpha);
    text("+" + euroFormatter.format(this.amount), this.pos.x, this.pos.y);

  }

  isDead() {
    return this.life > this.maxLife;
  }
}

function spawnDelta(delta) {
  const tier = getDeltaTier(delta);
  deltas.push(
      new Delta(
        delta,
        width/2 - progressMiddleTextWidth / 2 - styledTotalWidth * 0.85 + random(140, 200),
        CANVAS_HEIGHT - 170 - random(80, 140),
        tier
      )
    );

}
