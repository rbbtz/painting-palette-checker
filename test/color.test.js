const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/color.js');
const near = (a, b, e) => assert.ok(Math.abs(a - b) <= e, `${a} is not within ${e} of ${b}`);

test('contrast matches published WCAG values', () => {
  near(C.contrast('#000000', '#ffffff'), 21, 1e-9);
  near(C.contrast('#777777', '#ffffff'), 4.48, 0.005);
  near(C.contrast('#767676', '#ffffff'), 4.54, 0.005);
  assert.equal(C.contrast('#123456', '#fedcba'), C.contrast('#fedcba', '#123456'));
});
test('a near miss never displays as a pass', () => {
  assert.equal(C.shown(4.4999), '4.4');
  assert.equal(C.shown(4.5), '4.5');
  assert.deepEqual([2.9, 3, 4.5, 7].map(C.level), ['fail', 'large', 'AA', 'AAA']);
});
test('OKLab matches the reference values for white and red', () => {
  [
    [1, 0, 0],
    [0.62796, 0.22486, 0.12585],
  ].forEach((want, i) => C.lab(['#ffffff', '#ff0000'][i]).forEach((v, k) => near(v, want[k], 0.0005)));
});
test('a repair reaches the target, keeps the hue and makes a small change', () => {
  for (const [text, ground] of [
    ['#c9a24b', '#f3ead2'],
    ['#4f7a8c', '#22303a'],
    ['#7a7a7a', '#808080'],
    ['#d04a2a', '#e8c9a0'],
  ]) {
    const fixed = C.repair(text, ground);
    assert.ok(C.contrast(fixed, ground) >= 4.5);
    const hue = (h) => Math.atan2(C.lab(h)[2], C.lab(h)[1]);
    if (Math.hypot(C.lab(fixed)[1], C.lab(fixed)[2]) > 0.03) near(Math.cos(hue(fixed) - hue(text)), 1, 0.01);
  }
  assert.equal(C.repair('#000000', '#ffffff'), '#000000');
});
test('a repair always exists at 4.5, for any background', () => {
  for (let g = 0; g < 256; g += 5) {
    const ground = C.toHex([g, g, g]);
    assert.ok(C.contrast(C.repair('#8a5a3c', ground), ground) >= 4.5, ground);
  }
});
test('grays look the same in every simulation', () => {
  for (const v of ['protan', 'deutan', 'tritan'])
    C.toRgb(C.simulate('#808080', v)).forEach((x) => near(x, 128, 1));
});
test('red and green move closer together for red-green color blindness', () => {
  const [a, b] = ['#b5533c', '#5e7d2c'];
  for (const v of ['protan', 'deutan'])
    assert.ok(C.distance(C.simulate(a, v), C.simulate(b, v)) < C.distance(a, b) * 0.6);
});
test('extraction finds the colors that are there, with their shares', () => {
  const px = [];
  const put = (rgb, n) => {
    for (let i = 0; i < n; i++) px.push(...rgb, 255);
  };
  put([20, 30, 60], 700);
  put([230, 200, 120], 250);
  put([200, 40, 30], 50);
  px.push(0, 255, 0, 0);
  const found = C.extract(px, 3);
  assert.deepEqual(
    found.map((f) => f.hex),
    ['#141e3c', '#c8281e', '#e6c878'],
  );
  near(found[1].share, 0.05, 1e-9);
  assert.deepEqual(C.extract(px, 3), found);
  assert.equal(C.extract(px, 6).length, 3);
  assert.deepEqual(C.extract([0, 0, 0, 0], 6), []);
});
test('confused pairs are different to typical vision and alike in the simulation', () => {
  assert.deepEqual(C.confused(['#000000', '#ffffff'], 'deutan'), []);
  for (const [i, j] of C.confused(['#a8583c', '#6f7a35', '#1d3f8a'], 'deutan')) assert.ok(i === 0 && j === 1);
});
test('assigned jobs always meet their contrast targets, light or dark, for any palette', () => {
  const sets = [
    ['#233427', '#566440', '#8f7836', '#648191', '#8a9c96', '#bfbda4'],
    ['#808080'],
    ['#ff0000', '#00ff00', '#0000ff'],
    ['#777777', '#787878', '#797979'],
    ['#101010', '#f8f8f8', '#e0b010'],
  ];
  for (const s of sets)
    for (const dark of [false, true]) {
      const r = C.roles(s, dark);
      assert.ok(C.contrast(r.accent, r.ground) >= 4.5, `accent ${s}`);
      assert.ok(C.contrast(r.onAccent, r.accent) >= 4.5, `on accent ${s}`);
      assert.ok(C.contrast(r.second, r.ground) >= 3);
      assert.ok(C.contrast(r.text, r.ground) >= 4.5, `text ${s} ${r.text} ${r.ground}`);
    }
});
test('a wall is dark enough for white text', () => {
  for (const c of ['#f2c230', '#1d3f8a', '#e8e0d0', '#c43d3d'])
    assert.ok(C.contrast(C.wall([c]), '#ffffff') >= 4.5, c);
});
test('exports hold every color', () => {
  const cs = ['#112233', '#ddeeff', '#cc4422'],
    r = C.roles(cs);
  for (const k of ['css', 'json', 'tailwind'])
    for (const c of cs) assert.ok(C.exportAs(k, cs, r).includes(c));
  JSON.parse(C.exportAs('json', cs, r));
});
