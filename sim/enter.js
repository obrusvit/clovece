// How often the tuned player enters when it could also move the total: node sim/enter.js
const E = require('../engine.js'), { rngFrom } = require('./lib.js');
for (const act of [[0, 2], [0, 1, 2, 3]]) {
  const rng = rngFrom(5), w = act.length === 2 ? E.WEIGHTS.two : E.WEIGHTS.many, front = {}, onb = {}, danger = {};
  let turns = 0, real = 0;
  const add = (o, k, y) => { (o[k] = o[k] || [0, 0])[0] += y; o[k][1]++; };
  for (let g = 0; g < 20000 / act.length; g++) {
    let s = E.newState(act), i = g % act.length;
    for (;;) {
      const t = act[i], r = E.roll(s, t, rng), ps = E.plays(s, t, r), ch = E.best(s, t, r, w, rng); turns++;
      if (ps.length > 1) real++;
      const en = ps.some(p => p.steps[0] && p.steps[0].type === 'enter'), mv = ps.some(p => p.steps[0] && p.steps[0].type === 'move');
      if (en && mv) {
        const y = +(ch.steps[0].type === 'enter'), tr = s.pos[t].filter(p => p >= 0 && p < 40);
        if (tr.length) {
          const f = Math.max(...tr); add(front, 10 * Math.floor(f / 10), y); add(onb, tr.length, y);
          let safe = 1; for (const o of act) if (o !== t) safe *= 1 - E.hitChance(s, o, E.cell(t, f));
          if (f >= 20) add(danger, safe < 0.85 ? 'front20+ threatened' : 'front20+ calm', y);
        }
      }
      s = ch.state; if (E.hasWon(s, t)) break; i = (i + 1) % act.length;
    }
  }
  const pc = o => Object.fromEntries(Object.entries(o).map(([k, [a, n]]) => [k, (100 * a / n).toFixed(0) + '% of ' + n]));
  console.log(act.length + 'p  turns with a real choice', (100 * real / turns).toFixed(0) + '%', '\nenter by front-piece progress', pc(front), '\nby pieces on track', pc(onb), pc(danger));
}
