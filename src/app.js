(() => {
  const C = window.Color,
    WORKS = window.WORKS;
  const $ = (id) => document.getElementById(id);
  const VISION = [
    ['typical', 'Typical vision', ''],
    ['protan', 'Red-blind', 'protanopia'],
    ['deutan', 'Green-blind', 'deuteranopia'],
    ['tritan', 'Blue-blind', 'tritanopia'],
  ];
  let work = 0,
    own = null,
    found = [],
    colors = [],
    vision = 'typical',
    pick = [0, 5],
    pixels = null;

  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === false) continue;
      if (k === 'text') n.textContent = v;
      else if (k === 'on') for (const [t, f] of Object.entries(v)) n.addEventListener(t, f);
      else if (k === 'style') Object.assign(n.style, v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.filter(Boolean));
    return n;
  }
  const see = (hex) => C.simulate(hex, vision);
  const current = () => own || WORKS[work];
  const WORDS = { AAA: 'Any text', AA: 'Body text', large: 'Large text only', fail: 'Not for text' };

  function open(picture) {
    const img = new Image();
    img.onload = () => {
      const canvas = $('picture');
      const scale = Math.min(1, 760 / Math.max(img.width, img.height));
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      found = C.extract(pixels.data, 6);
      start();
    };
    img.onerror = () => {
      $('headline').textContent = 'That file is not a picture this browser can open. Try a JPEG or PNG.';
    };
    img.src = picture.src;
  }
  function start() {
    colors = found.map((f) => f.hex);
    // Open on a useful example: a failing pair near 3, where a small change makes a visible difference.
    const miss = ([i, j]) => Math.abs(C.contrast(colors[i], colors[j]) - 3);
    const failing = C.pairs(colors)
      .filter(([i, j]) => C.contrast(colors[i], colors[j]) < 4.5)
      .sort((a, b) => miss(a) - miss(b));
    pick = (failing[0] || [0, colors.length - 1]).slice().reverse();
    render();
    paint();
  }
  function paint() {
    const ctx = $('picture').getContext('2d');
    if (vision === 'typical') {
      ctx.putImageData(pixels, 0, 0);
      return;
    }
    const copy = new ImageData(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height),
      d = copy.data;
    const cache = new Map();
    for (let i = 0; i < d.length; i += 4) {
      const key = ((d[i] >> 1) << 14) | ((d[i + 1] >> 1) << 7) | (d[i + 2] >> 1);
      let v = cache.get(key);
      if (!v) {
        v = C.simulateRgb([d[i], d[i + 1], d[i + 2]], vision);
        cache.set(key, v);
      }
      d[i] = v[0];
      d[i + 1] = v[1];
      d[i + 2] = v[2];
    }
    ctx.putImageData(copy, 0, 0);
  }

  let slot = 0,
    dark = false;
  function render() {
    const w = current(),
      r = C.roles(colors, dark);
    slot = Math.min(slot, colors.length - 1);
    $('picture').setAttribute('aria-label', `${w.title}. Click to take a color from the picture.`);
    document.body.style.setProperty('--wall', C.wall(colors));
    document.body.style.setProperty('--floor', C.withLightness(C.wall(colors), 0.27));
    $('caption').replaceChildren(
      ...(own
        ? [el('strong', { text: w.title })]
        : [
            el('strong', { text: w.artist }),
            el('a', { href: w.link, target: '_blank', rel: 'noopener', text: w.title }),
            `, ${w.date}`,
            el('br'),
            w.medium,
          ]),
    );
    document
      .querySelectorAll('nav button')
      .forEach((b, i) => b.setAttribute('aria-pressed', String(!own && i === work)));

    const all = C.pairs(colors),
      good = all.filter(([i, j]) => C.contrast(colors[i], colors[j]) >= 4.5).length;
    $('headline').textContent =
      `${good} of ${all.length} color pairs ${good === 1 ? 'is' : 'are'} readable as body text`;
    $('palette').replaceChildren(
      ...colors.map((hex, i) =>
        el('button', {
          type: 'button',
          'aria-pressed': String(i === slot),
          'data-s': i,
          title: `${hex}, ${Math.round((found[i]?.share || 0) * 100)}% of the picture`,
          'aria-label': `Color ${i + 1}, ${hex}`,
          style: { background: see(hex), flexGrow: Math.max(found[i]?.share || 0, 0.07) },
          on: {
            click: () => {
              slot = i;
              render();
              document.querySelector(`[data-s="${i}"]`).focus();
            },
          },
        }),
      ),
    );
    $('edithint').replaceChildren(
      el('input', {
        type: 'color',
        value: colors[slot],
        'aria-label': 'Change the selected color',
        on: {
          change: (e) => {
            colors[slot] = e.target.value;
            render();
          },
        },
      }),
      el('span', {
        text: `${colors[slot]} is selected. Click the picture to replace it with a color you find there.`,
      }),
    );
    $('reset').hidden = colors.every((c, i) => c === found[i]?.hex);
    $('fixall').hidden = colors.every((c) => c === r.ground || C.contrast(c, r.ground) >= 4.5);
    uses(r, w);

    $('vision').replaceChildren(
      ...VISION.map(([id, name]) =>
        el('button', {
          type: 'button',
          'aria-pressed': String(vision === id),
          'data-v': id,
          text: name,
          on: {
            click: () => {
              vision = id;
              render();
              paint();
              document.querySelector(`[data-v="${id}"]`).focus();
            },
          },
        }),
      ),
    );
    const mixed = vision === 'typical' ? [] : C.confused(colors, vision);
    $('visionnote').textContent =
      vision === 'typical'
        ? 'Pick a type of color blindness to see the picture and the palette change.'
        : `Simulating ${VISION.find((v) => v[0] === vision)[2]}. ${mixed.length ? `${mixed.map(([i, j]) => `${colors[i]} and ${colors[j]}`).join('; ')} look nearly the same. Do not rely on color alone to tell them apart.` : 'No two colors in this palette collapse into each other.'}`;

    const grid = $('grid');
    grid.style.setProperty('--n', colors.length);
    grid.replaceChildren(
      ...colors.flatMap((ground, g) =>
        colors.map((text, t) => {
          if (g === t)
            return el(
              'div',
              { class: 'self' },
              el('span', { class: 'chip', style: { background: see(ground) } }),
              el('small', { text: ground }),
            );
          const ratio = C.contrast(text, ground),
            level = C.level(ratio);
          return el(
            'button',
            {
              type: 'button',
              'aria-pressed': String(pick[0] === t && pick[1] === g),
              'data-p': `${t}-${g}`,
              on: {
                click: () => {
                  pick = [t, g];
                  render();
                  document.querySelector(`[data-p="${t}-${g}"]`).focus();
                },
              },
            },
            el('span', {
              class: 'chip',
              'aria-hidden': 'true',
              style: { background: see(ground), color: see(text) },
              text: 'Aa',
            }),
            el('small', { class: ratio >= 4.5 ? 'yes' : 'no', text: C.shown(ratio) }),
            el('small', { class: ratio >= 4.5 ? 'yes' : 'no', text: WORDS[level] }),
            el('span', { class: 'sr', text: `, ${text} text on ${ground}` }),
          );
        }),
      ),
    );
    renderTest();
  }

  // The palette doing real jobs: a poster, a web page and a ticket.
  function uses(r, w) {
    const c = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, see(v)])),
      moved = [
        ['Text', r.text],
        ['Accent', r.accent],
        ['Second color', r.second],
      ].filter(([, v]) => !colors.includes(v));
    $('jobs').textContent =
      `The ${dark ? 'darkest' : 'lightest'} color becomes the ground and the rest get jobs that suit them. ${moved.length ? `${moved.map(([k]) => k).join(' and ')} ${moved.length > 1 ? 'were' : 'was'} adjusted to stay readable.` : 'Nothing needed adjusting.'}`;
    $('lightmode').setAttribute('aria-pressed', String(!dark));
    $('darkmode').setAttribute('aria-pressed', String(dark));
    const img = () => el('img', { src: w.src, alt: '' }),
      name = own ? 'Your picture' : w.artist.split(' ').at(-1) === 'IV' ? w.artist : w.artist;
    Object.assign($('poster').style, { background: c.ground, color: c.text });
    $('poster').replaceChildren(
      img(),
      el('strong', { text: name }),
      el('span', { text: 'March 6 to June 14' }),
      el('i', { style: { background: c.accent, color: c.onAccent }, text: 'Free on Fridays' }),
    );
    Object.assign($('site').style, { background: c.ground, color: c.text });
    $('site').replaceChildren(
      el(
        'div',
        { class: 'bar', style: { borderColor: c.second } },
        el('b', { text: 'Harbor Museum' }),
        el('span', { text: 'Visit' }),
        el('span', { text: 'Exhibitions' }),
        el('span', { text: 'Shop' }),
      ),
      el(
        'div',
        { class: 'body' },
        el(
          'div',
          {},
          el('strong', { text: `See ${own ? 'your picture' : w.title} in person` }),
          el('p', { text: 'On view in Gallery 4 through June. Tours meet at the front desk on weekends.' }),
          el('em', { style: { background: c.accent, color: c.onAccent }, text: 'Book a time' }),
          el('u', { style: { color: c.accent }, text: 'Plan a group visit' }),
        ),
        img(),
      ),
    );
    Object.assign($('ticket').style, { background: c.accent, color: c.onAccent });
    $('ticket').replaceChildren(
      el('strong', { text: 'Admit one' }),
      el('span', { text: 'Saturday, April 11' }),
      el('span', { text: '2:30 p.m.' }),
      el('div', { style: { background: c.ground, color: c.text }, text: 'Gallery 4' }),
    );
  }
  function sample(e) {
    const r = $('picture').getBoundingClientRect(),
      x = Math.floor(((e.clientX - r.left) / r.width) * pixels.width),
      y = Math.floor(((e.clientY - r.top) / r.height) * pixels.height);
    if (x < 0 || y < 0 || x >= pixels.width || y >= pixels.height) return null;
    const s = [0, 0, 0];
    let n = 0;
    for (let b = -1; b <= 1; b++)
      for (let a = -1; a <= 1; a++) {
        const X = x + a,
          Y = y + b;
        if (X < 0 || Y < 0 || X >= pixels.width || Y >= pixels.height) continue;
        const i = (Y * pixels.width + X) * 4;
        for (let k = 0; k < 3; k++) s[k] += pixels.data[i + k];
        n++;
      }
    return { hex: C.toHex(s.map((v) => v / n)), x: e.clientX - r.left, y: e.clientY - r.top };
  }
  $('picture').addEventListener('pointermove', (e) => {
    if (!pixels) return;
    const s = sample(e),
      l = $('loupe');
    l.hidden = !s;
    if (s) Object.assign(l.style, { background: see(s.hex), left: `${s.x}px`, top: `${s.y}px` });
  });
  $('picture').addEventListener('pointerleave', () => {
    $('loupe').hidden = true;
  });
  $('picture').addEventListener('click', (e) => {
    const s = pixels && sample(e);
    if (s) {
      colors[slot] = s.hex;
      render();
    }
  });
  $('lightmode').onclick = () => {
    dark = false;
    render();
  };
  $('darkmode').onclick = () => {
    dark = true;
    render();
  };
  $('fixall').onclick = () => {
    const g = C.roles(colors, dark).ground;
    colors = colors.map((c) => (c === g ? c : C.repair(c, g, 4.5) || c));
    render();
  };

  function renderTest() {
    const [t, g] = pick,
      text = colors[t],
      ground = colors[g],
      ratio = C.contrast(text, ground);
    const sample = (color) =>
      el(
        'div',
        { class: 'sample', style: { background: see(ground), color: see(color) } },
        el('strong', { text: 'Open late on Fridays' }),
        el('span', {
          text: 'The galleries stay open until nine. Last entry is at a quarter past eight, and the shop closes with the building.',
        }),
      );
    const boxes = [
      el(
        'div',
        {},
        sample(text),
        el('p', { text: `${text} on ${ground}. Contrast ${C.shown(ratio)}. ${WORDS[C.level(ratio)]}.` }),
      ),
    ];
    let title = 'This pair works for body text';
    if (ratio < 4.5) {
      const fixed = C.repair(text, ground);
      const darker = C.lab(fixed)[0] < C.lab(text)[0];
      title = 'The nearest color that works';
      boxes.push(
        el(
          'div',
          {},
          sample(fixed),
          el('p', {
            text: `${fixed} on ${ground}. Contrast ${C.shown(C.contrast(fixed, ground))}. The text is ${darker ? 'darker' : 'lighter'}, with the hue kept as close as a screen allows.`,
          }),
          el('button', {
            type: 'button',
            text: `Use ${fixed} in the palette`,
            on: {
              click: () => {
                colors[t] = fixed;
                render();
              },
            },
          }),
        ),
      );
    }
    $('test').replaceChildren(el('h2', { text: title }), el('div', { class: 'compare' }, ...boxes));
  }

  // The first painting comes with the page. The other five follow once it is on screen.
  const BLANK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='3'/%3E";
  const rest = new Promise((done) => {
    const more = el('script', { src: 'data/more.js' });
    more.onload = () => {
      window.MORE.forEach((src, i) => {
        WORKS[i + 1].src = src;
        $('works').querySelectorAll('img')[i + 1].src = src;
      });
      done();
    };
    window.addEventListener('load', () => setTimeout(() => document.head.append(more), 600));
  });
  $('works').append(
    ...WORKS.map((w, i) =>
      el(
        'button',
        {
          type: 'button',
          title: `${w.title}, ${w.artist}`,
          'aria-label': `${w.title}, ${w.artist}`,
          on: {
            click: async () => {
              own = null;
              work = i;
              await rest;
              if (!own && work === i) open(w);
            },
          },
        },
        el('img', { src: w.src || BLANK, alt: '' }),
      ),
    ),
    el(
      'label',
      {},
      'Use my picture',
      el('input', {
        type: 'file',
        accept: 'image/*',
        on: {
          change: (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
              own = { title: file.name, src: reader.result };
              open(own);
            };
            reader.readAsDataURL(file);
          },
        },
      }),
    ),
  );
  $('reset').addEventListener('click', start);
  $('copy').addEventListener('click', async () => {
    const css = C.exportAs($('kind').value, colors, C.roles(colors, dark));
    let done = false;
    try {
      await navigator.clipboard.writeText(css);
      done = true;
    } catch (_e) {
      const area = el('textarea', {});
      area.value = css;
      document.body.append(area);
      area.select();
      try {
        done = document.execCommand('copy');
      } catch (_x) {
        /* reported below */
      }
      area.remove();
    }
    $('copied').textContent = done ? 'Copied' : 'Your browser blocked copying';
    setTimeout(() => {
      $('copied').textContent = '';
    }, 2500);
  });
  open(WORKS[0]);
})();
