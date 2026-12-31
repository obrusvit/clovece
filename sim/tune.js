// Cross-entropy search for the evaluation weights: node sim/tune.js <2|4> [generations] [games]
const { pool, rngFrom } = require('./lib.js'), E = require('../engine.js');
(async () => {
  const players = +process.argv[2] || 2, gens = +process.argv[3] || 25, games = +process.argv[4] || 3200;
  const pl = pool(), rng = rngFrom(players * 77), n = E.FEATURES.length;
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  // progress is pinned to 1: only ratios matter
  let mu = players === 2 ? [1, 1, 0, 0, -1, -1, -1, -1, 0, 0] : [1, 1, 0, 0, -1, -1, -.3, -.3, 0, 0];
  let sd = Array(n).fill(0.8); sd[0] = 0; let champ = mu.slice();
  for (let g = 0; g < gens; g++) {
    const pop = Array.from({ length: 56 }, (_, i) => (i ? mu.map((m, k) => m + sd[k] * gauss()) : mu.slice()));
    const res = await Promise.all(pop.map((a, i) => pl.match({ a, b: champ, players, games, seed: g * 1000 + i + 1 })));
    const el = pop.map((w, i) => ({ w, p: res[i].p })).sort((x, y) => y.p - x.p).slice(0, 12);
    mu = mu.map((_, k) => el.reduce((s, e) => s + e.w[k], 0) / el.length);
    sd = sd.map((_, k) => (k ? Math.sqrt(el.reduce((s, e) => s + (e.w[k] - mu[k]) ** 2, 0) / el.length) + 0.25 / (g + 2) : 0));
    const c = await pl.match({ a: mu, b: champ, players, games: games * 8, seed: g + 500001 });
    if (c.p > 1 / players) champ = mu.slice();
    console.log(g, 'mean vs champ', c.p.toFixed(4), JSON.stringify(mu.map(x => +x.toFixed(2))));
  }
  console.log('CHAMP', JSON.stringify(champ.map(x => +x.toFixed(3))));
  pl.close();
})();
