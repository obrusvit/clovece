// Rules + computer player for "Člověče, nezlob se". Used by the page (global `Engine`)
// and by the Node simulator/tests (require). No DOM access in here.
(function (root) {
  'use strict';

  // A piece's position is its progress along its own route:
  //   -1 = base, 0 = own start square, 0..39 = shared track, 40..43 = own final area.
  const BASE = -1, TRACK = 40, END = 44;
  // Seats are clockwise, start squares are 10 apart: 0 blue, 1 red, 2 green, 3 yellow.
  const cell = (seat, p) => (p + seat * 10) % TRACK;

  const newState = active => ({
    active: active.slice(),
    pos: [0, 1, 2, 3].map(() => [BASE, BASE, BASE, BASE]),
  });
  const clone = s => ({ active: s.active, pos: s.pos.map(a => a.slice()) });
  const die = rng => 1 + Math.floor(rng() * 6);
  const hasWon = (s, seat) => s.pos[seat].every(p => p >= TRACK);

  const canStep = (own, i, n) => own[i] >= 0 && own[i] + n < END && !own.includes(own[i] + n);

  // "In the game": on the track, or in the final area with room left to advance.
  function inGame(s, seat) {
    const own = s.pos[seat];
    return own.some((p, i) => p >= 0 && (p < TRACK || canStep(own, i, 1) || canStep(own, i, 2) || canStep(own, i, 3)));
  }
  const attempts = (s, seat) => (inGame(s, seat) ? 1 : 3);

  // A roll is { sixes, last }: every 6 rolls again, so it always ends with last = 1..5.
  function roll(s, seat, rng) {
    for (let n = attempts(s, seat); n > 0; n--) {
      let sixes = 0, r;
      while ((r = die(rng)) === 6) sixes++;
      if (sixes || n === 1) return { sixes, last: r };
    }
  }

  // Legal next steps. Each 6 may enter a piece; whatever is left moves ONE piece by the total.
  // If no piece can use the full total, sixes are dropped until something fits.
  function moves(s, seat, r) {
    const own = s.pos[seat], out = [];
    if (!r.last) return out;
    if (r.sixes && own.includes(BASE) && !own.includes(0)) {
      own.forEach((p, i) => { if (p === BASE) out.push({ type: 'enter', piece: i, to: 0 }); });
    }
    for (let k = r.sixes; k >= 0; k--) {
      const n = 6 * k + r.last;
      let any = false;
      for (let i = 0; i < 4; i++) if (canStep(own, i, n)) { any = true; out.push({ type: 'move', piece: i, steps: n, to: own[i] + n }); }
      if (any) break;
    }
    return out;
  }

  // Applies a step in place. Returns the part of the roll still unused and any captured piece.
  function apply(s, seat, r, m) {
    s.pos[seat][m.piece] = m.to;
    let captured = null;
    if (m.to < TRACK) {
      const c = cell(seat, m.to);
      for (const o of s.active) if (o !== seat) {
        const i = s.pos[o].findIndex(p => p >= 0 && p < TRACK && cell(o, p) === c);
        if (i >= 0) { s.pos[o][i] = BASE; captured = { seat: o, piece: i }; }
      }
    }
    return { roll: m.type === 'enter' ? { sixes: r.sixes - 1, last: r.last } : { sixes: 0, last: 0 }, captured };
  }

  // Every complete way to use a roll: [{ steps, state }]
  function plays(s, seat, r) {
    const res = [];
    (function go(st, rr, steps) {
      let ms = hasWon(st, seat) ? [] : moves(st, seat, rr), entered = false;
      if (!ms.length) { res.push({ steps, state: st }); return; }
      for (const m of ms) {
        if (m.type === 'enter') { if (entered) continue; entered = true; } // base pieces are interchangeable
        const n = clone(st);
        go(n, apply(n, seat, rr, m).roll, steps.concat(m));
      }
    })(s, r, []);
    return res;
  }

  // P(a roll's total is exactly d). Totals are 6k + 1..5, so multiples of 6 never happen.
  const P = Array.from({ length: 41 }, (_, d) => (d < 1 || d % 6 === 0 ? 0 : Math.pow(1 / 6, Math.floor(d / 6) + 1)));

  // Chance that `att` can land on track cell c with its next roll.
  function hitChance(s, att, c) {
    const own = s.pos[att], q = (c - att * 10 + 40) % 40; // target in attacker's own progress
    let pr = 0;
    for (const p of own) if (p >= 0 && p < q) pr += P[q - p];
    if (own.includes(BASE) && !own.includes(0)) {
      const six = attempts(s, att) === 3 ? 1 - Math.pow(5 / 6, 3) : 1 / 6;
      pr = pr * 7 / 6 + (q === 0 ? six : six * P[q]); // 7/6: a spare six enters a piece, the rest still hits
    }
    return Math.min(1, pr);
  }

  const FEATURES = ['progress', 'out', 'runner', 'home', 'riskValue', 'riskCount', 'oppProgress', 'oppOut', 'threat', 'startBlock'];
  function features(s, seat) {
    const f = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], own = s.pos[seat];
    for (const p of own) {
      if (p < 0) continue;
      f[0] += p / 10; f[1]++; f[2] += p * p / 100;
      if (p >= TRACK) { f[3]++; continue; }
      let safe = 1;
      for (const o of s.active) if (o !== seat) safe *= 1 - hitChance(s, o, cell(seat, p));
      f[4] += (1 - safe) * p / 10; f[5] += 1 - safe;
    }
    for (const o of s.active) if (o !== seat) for (const p of s.pos[o]) {
      if (p < 0) continue;
      f[6] += p / 10; f[7]++;
      if (p < TRACK) f[8] += hitChance(s, seat, cell(o, p)) * p / 10;
    }
    if (own.includes(0) && own.includes(BASE)) f[9] = 1;
    return f;
  }
  const score = (s, seat, w) => {
    if (hasWon(s, seat)) return 1e9;
    const f = features(s, seat);
    let v = 0;
    for (let i = 0; i < f.length; i++) v += f[i] * w[i];
    return v;
  };

  function best(s, seat, r, w, rng) {
    const ps = plays(s, seat, r);
    if (ps.length === 1) return ps[0];
    let b = null, bv = -Infinity;
    for (const p of ps) {
      const v = score(p.state, seat, w) + (rng || Math.random)() * 1e-6;
      if (v > bv) { bv = v; b = p; }
    }
    return b;
  }

  // Tuned by sim/tune.js, order as in FEATURES.
  const WEIGHTS = {
    two: [1, 1.917, 0.123, 0.671, -2.628, 0.267, -1.319, -1.979, 2.352, -0.19],
    many: [1, 1.64, 0.525, 0.741, -3.039, -1.614, -0.854, -0.621, 0.556, 0.19],
  };
  const weightsFor = s => (s.active.length === 2 ? WEIGHTS.two : WEIGHTS.many);

  const api = { BASE, TRACK, END, FEATURES, WEIGHTS, weightsFor, cell, newState, clone, die, hasWon, inGame, attempts, roll, moves, apply, plays, hitChance, features, score, best };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
