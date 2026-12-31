const test = require('node:test'), assert = require('node:assert');
const E = require('../engine.js');
const st = (o, active = [0, 2]) => { const s = E.newState(active); for (const k in o) s.pos[k] = o[k].slice(); return s; };
const seq = (...d) => () => (d.shift() - 0.5) / 6;

test('three attempts with nothing in the game, one otherwise', () => {
  assert.equal(E.attempts(st({}), 0), 3);
  assert.equal(E.attempts(st({ 0: [5, -1, -1, -1] }), 0), 1);
  assert.equal(E.attempts(st({ 0: [43, 42, -1, -1] }), 0), 3); // finished pieces cannot move
  assert.equal(E.attempts(st({ 0: [40, -1, -1, -1] }), 0), 1); // can still advance inside
  assert.deepEqual(E.roll(st({}), 0, seq(1, 2, 6, 6, 3)), { sixes: 2, last: 3 });
  assert.deepEqual(E.roll(st({}), 0, seq(1, 2, 3)), { sixes: 0, last: 3 });
});
test('6 then 4: move 10, or enter and then move 4', () => {
  const s = st({ 0: [5, -1, -1, -1] }), ms = E.moves(s, 0, { sixes: 1, last: 4 });
  assert.deepEqual(ms.filter(m => m.type === 'move').map(m => m.to), [15]);
  assert.equal(ms.filter(m => m.type === 'enter').length, 3);
  const a = E.apply(s, 0, { sixes: 1, last: 4 }, ms.find(m => m.type === 'enter'));
  assert.deepEqual(a.roll, { sixes: 0, last: 4 });
  assert.deepEqual(E.moves(s, 0, a.roll).map(m => m.to).sort((x, y) => x - y), [4, 9]);
});
test('own piece on start blocks entry; own pieces cannot share a square', () => {
  const ms = E.moves(st({ 0: [0, 4, -1, -1] }), 0, { sixes: 0, last: 4 });
  assert.deepEqual(ms.map(m => m.piece), [1]);
  assert.ok(E.moves(st({ 0: [0, 4, -1, -1] }), 0, { sixes: 1, last: 4 }).every(m => m.type === 'move'));
});
test('capture sends the opponent home, final area is safe and exact', () => {
  const s = st({ 0: [18, 38, -1, -1], 2: [0, 42, -1, -1] });
  const m = E.moves(s, 0, { sixes: 0, last: 2 }).find(x => x.piece === 0);
  assert.deepEqual(E.apply(s, 0, { sixes: 0, last: 2 }, m).captured, { seat: 2, piece: 0 });
  assert.deepEqual(s.pos[2], [-1, 42, -1, -1]);
  assert.equal(E.moves(st({ 0: [42, -1, -1, -1] }), 0, { sixes: 0, last: 2 }).length, 0);
});
test('unusable sixes are dropped rather than losing the whole roll', () => {
  assert.deepEqual(E.moves(st({ 0: [38, 43, 42, 41] }), 0, { sixes: 1, last: 2 }).map(m => m.to), [40]);
});
test('a piece exactly 6 ahead of an attacker cannot be hit', () => {
  assert.equal(E.hitChance(st({ 2: [5, 43, 42, 41] }), 2, E.cell(2, 11)), 0);
  assert.ok(E.hitChance(st({ 2: [5, 43, 42, 41] }), 2, E.cell(2, 10)) > 0.16);
});
test('invariants hold over random games, and hitChance matches brute force', () => {
  for (let g = 0; g < 200; g++) {
    const s = E.newState([0, 1, 2, 3]); let t = 0;
    for (; ; t = (t + 1) % 4) {
      let r = E.roll(s, t, Math.random), ms;
      while ((ms = E.moves(s, t, r)).length) r = E.apply(s, t, r, ms[Math.floor(Math.random() * ms.length)]).roll;
      const seen = new Set();
      for (const o of s.active) for (const p of s.pos[o]) if (p >= 0) {
        const k = p < 40 ? 'c' + E.cell(o, p) : o + ':' + p; assert.ok(!seen.has(k)); assert.ok(p < 44); seen.add(k);
      }
      if (E.hasWon(s, t)) break;
    }
  }
  const s = st({ 0: [3, 11, -1, -1], 2: [30, -1, -1, -1] }), c = E.cell(2, 30); // blue progress 10
  let hit = 0; const N = 200000;
  for (let i = 0; i < N; i++) {
    const r = E.roll(s, 0, Math.random);
    if (E.plays(s, 0, r).some(p => p.state.pos[2][0] === -1)) hit++;
  }
  assert.ok(Math.abs(hit / N - E.hitChance(s, 0, c)) < 0.004, `${hit / N} vs ${E.hitChance(s, 0, c)}`);
});
