function easeOutCubic(t) {
  return 1 - pow(1 - t, 3);
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * pow(t - 1, 3) + c1 * pow(t - 1, 2);
}

function easeInOutCubic(t) {
  return t < 0.5
    ? 4 * t * t * t
    : 1 - pow(-2 * t + 2, 3) / 2;
}


function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function getDeltaTier(delta) {
  if (delta >= 1000) return 4;
  if (delta >= 500) return 3;
  if (delta >= 200) return 2;
  return 1;
}

const locale = () => (MASJID.language === "en" ? "en-GB" : MASJID.language);
const euroFormatter = {
  format: (n) => new Intl.NumberFormat(locale(), { style: "currency", currency: MASJID.currency, minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n),
};
// Dutch amounts end in ,-
const MONEY_END = () => (MASJID.language === "nl" && MASJID.currency === "EUR" ? ",-" : "");
const label = (k) => (MASJID.labels[k] || [""])[0];
