// From the looks in masjid.json to CSS. Used by the server (/theme.css) and by the Looks page (draft), so both always agree.
(function (out) {
  // What a masjid can set, with the neutral defaults
  const LOOKS = {
    colors: {
      main: "#1d3557",         // background of the screens
      mainDark: "#10203a",     // its darker side
      mainLight: "#35557f",    // its lighter glow
      accent: "#e6c987",       // Arabic text and lines on a dark background
      accentStrong: "#c29d52", // lines on a light background
      accentDark: "#7a5c22",   // Arabic text on a light background
      paper: "#f7f5ef",        // light background, text on dark
      ink: "#141c28",          // text on light
      muted: "#586272",        // quiet text on light
      action: "#2f6690",       // buttons in the dashboard
    },
    fonts: { text: "Fustat", arabic: "Naskh", arabicTitle: "Amiri" },
    corners: 1,                // 0 = square, 1 = normal, 1.5 = rounder
    pattern: true,
  };
  const COLOR = /^#[0-9a-f]{6}$/i, FONT = /^[\p{L}\d _-]{1,60}$/u;

  // Fills in what is missing; throws on a value that is not allowed
  function check(looks) {
    const l = looks || {}, r = { colors: {}, fonts: {} };
    for (const [k, d] of Object.entries(LOOKS.colors)) {
      r.colors[k] = String((l.colors || {})[k] ?? d).toLowerCase();
      if (!COLOR.test(r.colors[k])) throw new Error(`Colour ${k}: use #rrggbb`);
    }
    for (const [k, d] of Object.entries(LOOKS.fonts)) {
      r.fonts[k] = String((l.fonts || {})[k] ?? d).trim();
      if (!FONT.test(r.fonts[k])) throw new Error(`Font ${k}: letters, digits and spaces only`);
    }
    r.corners = Number(l.corners ?? LOOKS.corners);
    if (!(r.corners >= 0 && r.corners <= 2)) throw new Error("Corners: 0 to 2");
    r.pattern = l.pattern !== false;
    return r;
  }

  const dash = (k) => k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",");

  // version: makes the browser fetch a changed pattern; ratio: height / width of the pattern tile
  function css(looks, { version = "", ratio = 1 } = {}) {
    const l = check(looks), v = [];
    for (const [k, c] of Object.entries(l.colors)) v.push(`--${dash(k)}: ${c};`, `--${dash(k)}-rgb: ${rgb(c)};`);
    v.push(`--sans: "${l.fonts.text}", "${l.fonts.arabic}", system-ui, sans-serif;`,
      `--ar: "${l.fonts.arabic}", Amiri, serif;`, `--ar-display: "${l.fonts.arabicTitle}", Naskh, serif;`,
      `--corners: ${l.corners};`, `--pattern: ${l.pattern ? `url("/assets/pattern?v=${version}")` : "none"};`,
      `--pattern-size: 216px ${Math.round(216 * ratio)}px;`, `--pattern-small: 130px ${Math.round(130 * ratio)}px;`);
    return `:root {\n  ${v.join("\n  ")}\n}\n`;
  }

  Object.assign(out, { LOOKS, check, css });
})(typeof module === "object" ? module.exports : (window.THEME = {}));
