// Fast self-play helpers + a tiny worker pool.
const { Worker, isMainThread, parentPort } = require('worker_threads');
const os = require('os');
const E = require('../engine.js');

const rngFrom = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// policy = weight vector, or { rollouts, w } for Monte Carlo lookahead on top of w
function pick(s, seat, r, pol, others, rng) {
  if (Array.isArray(pol)) return E.best(s, seat, r, pol, rng).state;
  const ps = E.plays(s, seat, r);
  if (ps.length === 1) return ps[0].state;
  // Overrides the base policy only when a play wins clearly (2 s.e.) more rollouts, so noise can't hurt it.
  const base = E.best(s, seat, r, pol.w, rng).state, n = pol.rollouts;
  const wins = st => { if (E.hasWon(st, seat)) return Infinity; let w = 0; for (let i = 0; i < n; i++) if (run(E.clone(st), next(s.active, seat), () => pol.w, rng).winner === seat) w++; return w; };
  const same = st => st.pos[seat].slice().sort().join() === base.pos[seat].slice().sort().join();
  let b = base, bv = wins(base); const p0 = Math.min(1, bv / n);
  bv += 2 * Math.sqrt(2 * n * Math.max(0.02, p0 * (1 - p0)));
  for (const p of ps) if (!same(p.state)) { const w = wins(p.state); if (w > bv) { bv = w; b = p.state; } }
  return b;
}
const next = (active, t) => active[(active.indexOf(t) + 1) % active.length];
function run(s, t, polOf, rng) {
  for (let turns = 1; ; turns++) {
    s = pick(s, t, E.roll(s, t, rng), polOf(t), null, rng);
    if (E.hasWon(s, t)) return { winner: t, turns };
    t = next(s.active, t);
  }
}
// A plays one seat (rotating), B plays every other one. Who starts also rotates.
function match({ a, b, players, games, seed }) {
  const rng = rngFrom(seed), act = players === 2 ? [0, 2] : [0, 1, 2, 3].slice(0, players);
  let wins = 0, turns = 0, first = 0;
  for (let g = 0; g < games; g++) {
    const me = act[g % players], start = act[Math.floor(g / players) % players];
    const r = run(E.newState(act), start, t => (t === me ? a : b), rng);
    if (r.winner === me) wins++; if (r.winner === start) first++; turns += r.turns;
  }
  return { wins, games, turns, first };
}

if (!isMainThread) parentPort.on('message', ({ id, job }) => parentPort.postMessage({ id, res: match(job) }));

function pool() {
  const n = Math.max(1, os.cpus().length - 2), ws = Array.from({ length: n }, () => new Worker(__filename));
  const wait = new Map(), q = [], idle = ws.slice(); let id = 0;
  const pump = () => { while (idle.length && q.length) idle.pop().postMessage(q.shift()); };
  ws.forEach(w => w.on('message', m => { idle.push(w); wait.get(m.id)(m.res); wait.delete(m.id); pump(); }));
  const send = job => new Promise(r => { wait.set(++id, r); q.push({ id, job }); pump(); });
  return {
    close: () => ws.forEach(w => w.terminate()),
    async match(job, chunk = 400) {
      const parts = [];
      for (let g = 0, k = 0; g < job.games; g += chunk, k++) parts.push(send({ ...job, games: Math.min(chunk, job.games - g), seed: job.seed * 1009 + k * 7919 }));
      const t = { wins: 0, games: 0, turns: 0, first: 0 };
      for (const r of await Promise.all(parts)) for (const k in t) t[k] += r[k];
      const p = t.wins / t.games;
      return { p, ci: 1.96 * Math.sqrt(p * (1 - p) / t.games), len: t.turns / t.games, first: t.first / t.games };
    },
  };
}
module.exports = { match, pool, rngFrom };
