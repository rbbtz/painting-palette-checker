/* Color math with no page code: contrast, OKLab, palette extraction, color blindness simulation and repairs. */
((root) => {
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const toHex = (rgb) =>
    `#${rgb
      .map((v) =>
        Math.round(clamp(v, 0, 255))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')}`;
  const linear = (v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const gamma = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

  // WCAG 2 relative luminance and contrast ratio.
  const luminance = (hex) => {
    const [r, g, b] = toRgb(hex).map(linear);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  function contrast(a, b) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  }
  // Round down, so 4.499 never displays as a passing 4.5.
  const shown = (ratio) => (Math.floor(ratio * 10 + 1e-9) / 10).toFixed(1);
  const level = (ratio) => (ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'large' : 'fail');

  // OKLab (Björn Ottosson, 2020): distances here track how different two colors look.
  function linToLab([r, g, b]) {
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  }
  function labToLin([L, a, b]) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3,
      m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
      s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
  }
  const lab = (hex) => linToLab(toRgb(hex).map(linear));
  const distance = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));

  // Full-strength simulation matrices from Machado, Oliveira and Fernandes (2009), applied in linear light.
  const VISION = {
    typical: null,
    protan: [
      [0.152286, 1.052583, -0.204868],
      [0.114503, 0.786281, 0.099216],
      [-0.003882, -0.048116, 1.051998],
    ],
    deutan: [
      [0.367322, 0.860646, -0.227968],
      [0.280085, 0.672501, 0.047413],
      [-0.01182, 0.04294, 0.968881],
    ],
    tritan: [
      [1.255528, -0.076749, -0.178779],
      [-0.078411, 0.930809, 0.147602],
      [0.004733, 0.691367, 0.3039],
    ],
  };
  function simulateRgb(rgb, vision) {
    const m = VISION[vision];
    if (!m) return rgb;
    const lin = rgb.map(linear);
    return m.map((row) => gamma(clamp(row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2])));
  }
  const simulate = (hex, vision) => toHex(simulateRgb(toRgb(hex), vision));

  // Keep hue and as much color strength as the screen can show, change only lightness.
  function withLightness(hex, L) {
    const [, a, b] = lab(hex);
    const fits = (k) => labToLin([L, a * k, b * k]).every((v) => v >= -1e-4 && v <= 1.0001);
    let k = 1;
    if (!fits(1)) {
      let lo = 0,
        hi = 1;
      for (let i = 0; i < 20; i++) {
        k = (lo + hi) / 2;
        if (fits(k)) lo = k;
        else hi = k;
      }
      k = lo;
    }
    return toHex(labToLin([L, a * k, b * k]).map((v) => gamma(clamp(v))));
  }
  // The smallest lightness change to `text` that reaches `target` against `ground`. Null if none does.
  function repair(text, ground, target = 4.5) {
    if (contrast(text, ground) >= target) return text;
    const start = lab(text)[0];
    for (let step = 1; step <= 1000; step++) {
      const options = [start - step / 1000, start + step / 1000]
        .filter((L) => L >= 0 && L <= 1)
        .map((L) => withLightness(text, L))
        .filter((h) => contrast(h, ground) >= target);
      if (options.length) return options.sort((x, y) => distance(x, text) - distance(y, text))[0];
    }
    return null;
  }

  /*
   * Palette from pixels: k-means in OKLab. Starting points are picked farthest apart, not at random,
   * so the same picture always gives the same palette. Color counts for more than lightness when grouping,
   * and stronger colors count for more when averaging. Plain averages of brushwork come out gray.
   */
  function extract(data, count = 6) {
    const bins = new Map();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
      const b = bins.get(key) || [0, 0, 0, 0];
      const lin = [linear(data[i]), linear(data[i + 1]), linear(data[i + 2])];
      b[0] += lin[0];
      b[1] += lin[1];
      b[2] += lin[2];
      b[3]++;
      bins.set(key, b);
    }
    const all = [...bins.values()].map(([r, g, b, n]) => ({ p: linToLab([r / n, g / n, b / n]), n }));
    if (!all.length) return [];
    const total = all.reduce((s, x) => s + x.n, 0);
    // Ignore specks when choosing starting points, but keep every pixel for the averages.
    const seeds = all.filter((x) => x.n >= total * 0.0004);
    const pool = seeds.length >= count ? seeds : all;
    const far = (p, q) => (p[0] - q[0]) ** 2 + 6 * ((p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2);
    const vivid = (p) => 0.02 + Math.hypot(p[1], p[2]) ** 1.5;
    let centers = [pool.reduce((a, b) => (b.n > a.n ? b : a)).p];
    while (centers.length < Math.min(count, pool.length)) {
      let best = null,
        score = -1;
      for (const x of pool) {
        const d = Math.min(...centers.map((c) => far(c, x.p))) * Math.sqrt(x.n);
        if (d > score) {
          score = d;
          best = x.p;
        }
      }
      if (score <= 1e-9) break;
      centers.push(best);
    }
    let share = [];
    for (let round = 0; round < 24; round++) {
      const sums = centers.map(() => [0, 0, 0, 0, 0]);
      for (const x of all) {
        let k = 0,
          d = Infinity;
        centers.forEach((c, i) => {
          const v = far(c, x.p);
          if (v < d) {
            d = v;
            k = i;
          }
        });
        const s = sums[k],
          w = x.n * vivid(x.p);
        s[0] += x.p[0] * w;
        s[1] += x.p[1] * w;
        s[2] += x.p[2] * w;
        s[3] += x.n;
        s[4] += w;
      }
      centers = centers.map((c, i) => (sums[i][3] ? sums[i].slice(0, 3).map((v) => v / sums[i][4]) : c));
      share = sums.map((s) => s[3] / total);
    }
    return centers
      .map((c, i) => ({ hex: toHex(labToLin(c).map((v) => gamma(clamp(v)))), share: share[i], L: c[0] }))
      .sort((a, b) => a.L - b.L)
      .map(({ hex, share: s }) => ({ hex, share: s }));
  }

  function pairs(colors) {
    const out = [];
    for (let i = 0; i < colors.length; i++) for (let j = i + 1; j < colors.length; j++) out.push([i, j]);
    return out;
  }
  // Pairs that look clearly different with typical vision and nearly alike in the simulation.
  const confused = (colors, vision) =>
    pairs(colors).filter(
      ([i, j]) =>
        distance(colors[i], colors[j]) >= 0.1 &&
        distance(simulate(colors[i], vision), simulate(colors[j], vision)) < 0.06,
    );

  /*
   * Give the palette jobs. The ground is the lightest or darkest color, text is the color that reads best on it, and the accent
   * is the most vivid color left. Anything that falls short gets the smallest lightness change that reaches its target.
   */
  function roles(colors, dark = false) {
    const byLight = [...colors].sort((a, b) => lab(b)[0] - lab(a)[0]),
      ground = dark ? byLight.at(-1) : byLight[0];
    const strength = (c) => Math.hypot(lab(c)[1], lab(c)[2]),
      rest = colors.filter((c) => c !== ground).sort((a, b) => contrast(b, ground) - contrast(a, ground));
    const text = rest[0] || (dark ? '#ffffff' : '#000000'),
      left = rest.slice(1).sort((a, b) => strength(b) - strength(a)),
      accent = left[0] || text,
      second = left[1] || accent;
    const fix = (c, on, need) => repair(c, on, need) || (luminance(on) > 0.18 ? '#000000' : '#ffffff');
    const a = fix(accent, ground, 4.5),
      black = contrast('#000000', a),
      white = contrast('#ffffff', a);
    return {
      ground,
      text: fix(text, ground, 7),
      accent: a,
      onAccent: contrast(ground, a) >= 4.5 ? ground : black > white ? '#000000' : '#ffffff',
      second: fix(second, ground, 3),
    };
  }
  // A wall color from the picture. Yellows and olives turn to mud when darkened, so other hues are preferred.
  function wall(colors) {
    const worth = (c) => {
      const [, a, b] = lab(c),
        hue = Math.atan2(b, a) * 57.3;
      return Math.hypot(a, b) * (hue > 50 && hue < 135 ? 0.3 : 1);
    };
    return withLightness([...colors].sort((a, b) => worth(b) - worth(a))[0], 0.38);
  }
  function exportAs(kind, colors, r) {
    const all = {
      ...Object.fromEntries(colors.map((c, i) => [`color-${i + 1}`, c])),
      ground: r.ground,
      text: r.text,
      accent: r.accent,
      'on-accent': r.onAccent,
      second: r.second,
    };
    if (kind === 'json')
      return JSON.stringify(
        Object.fromEntries(Object.entries(all).map(([k, v]) => [k, { $type: 'color', $value: v }])),
        null,
        2,
      );
    if (kind === 'tailwind')
      return `@theme {\n${Object.entries(all)
        .map(([k, v]) => `  --color-${k.replace('color-', 'painting-')}: ${v};`)
        .join('\n')}\n}`;
    return `:root {\n${Object.entries(all)
      .map(([k, v]) => `  --${k}: ${v};`)
      .join('\n')}\n}`;
  }

  const api = {
    roles,
    wall,
    exportAs,
    toRgb,
    toHex,
    luminance,
    contrast,
    shown,
    level,
    lab,
    distance,
    simulate,
    simulateRgb,
    withLightness,
    repair,
    extract,
    pairs,
    confused,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Color = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
