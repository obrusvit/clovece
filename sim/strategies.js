// Tournament behind the strategy section: node sim/strategies.js [games] [2|4|2,4]
const { pool } = require('./lib.js'), E = require('../engine.js');
const I = Object.fromEntries(E.FEATURES.map((f, i) => [f, i]));
const w = o => { const a = Array(E.FEATURES.length).fill(0); for (const k in o) a[I[k]] = o[k]; return a; };
const edit = (base, o) => { const a = base.slice(); for (const k in o) a[I[k]] = o[k]; return a; };
(async () => {
  const only = process.argv[4] || ''; // substring filter on the row name
  const pl = pool(), games = +process.argv[2] || 40000;
  let seed = 10;
  for (const players of (process.argv[3] || '2,4').split(',').map(Number)) {
    const T = players === 2 ? E.WEIGHTS.two : E.WEIGHTS.many, big = 1000;
    const S = {
      random: w({}),
      'runner: advance front piece': w({ runner: 1 }),
      'even: advance rear piece': w({ runner: -1 }),
      'enter first, then runner': w({ out: big, runner: 1 }),
      'capture first, then runner': w({ oppProgress: -big, runner: 1 }),
      'safety first': w({ riskValue: -big, riskCount: -big, runner: 1 }),
      'capture > enter > runner': w({ oppProgress: -big * 1000, out: big, runner: 1 }),
      'capture > enter > safety > runner': w({ oppProgress: -1e8, out: 1e4, riskValue: -100, runner: 1 }),
      tuned: T,
    };
    const show = async (name, a, b, g = games) => {
      if (!name.includes(only)) return;
      const r = await pl.match({ a, b, players, games: g, seed: seed++ }, a.rollouts ? 10 : 400);
      console.log(`${players}p  ${name.padEnd(52)} ${(100 * r.p).toFixed(1)}% ±${(100 * r.ci).toFixed(1)}  turns ${r.len.toFixed(0)}  starter ${(100 * r.first).toFixed(1)}%`);
    };
    for (const k in S) await show(k + '  vs random', S[k], S.random);
    for (const k in S) await show(k + '  vs tuned', S[k], T);
    await show('tuned, ignores own risk  vs tuned', edit(T, { riskValue: 0, riskCount: 0 }), T);
    await show('tuned, ignores captures  vs tuned', edit(T, { oppProgress: 0, oppOut: 0 }), T);
    await show('tuned, ignores threats  vs tuned', edit(T, { threat: 0 }), T);
    await show('tuned, never enters by choice  vs tuned', edit(T, { out: -big }), T);
    await show('tuned, always enters if possible  vs tuned', edit(T, { out: big }), T);
    await show('tuned, always front piece on ties (runner+1)  vs tuned', edit(T, { runner: 1 }), T);
    await show('tuned, brings up the rear (runner-1)  vs tuned', edit(T, { runner: -1 }), T);
    await show('lookahead (200 rollouts/play)  vs tuned', { rollouts: 200, w: T }, T, players === 2 ? 1000 : 800);
  }
  pl.close();
})();
