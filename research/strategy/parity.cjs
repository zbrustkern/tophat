#!/usr/bin/env node
'use strict';

// Offline: node research/strategy/parity.cjs [random case count] [seed]
// Bundles the real local TS implementation in memory; Python uses only stdlib.
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { buildSync } = require('esbuild');

const root = path.resolve(__dirname, '../..');
const count = Number(process.argv[2] ?? 10000);
const seed = Number(process.argv[3] ?? 110008);
assert(Number.isSafeInteger(count) && count >= 0, 'Count must be a nonnegative integer');
assert(Number.isSafeInteger(seed) && seed >= 0 && seed <= 0xffffffff, 'Seed must be uint32');
const built = buildSync({
  absWorkingDir: root, entryPoints: ['src/lib/calculations/contribution.ts'],
  bundle: true, platform: 'node', format: 'cjs', write: false,
  tsconfig: path.join(root, 'tsconfig.json'),
});
const local = { exports: {} };
new Function('module', 'exports', 'require', built.outputFiles[0].text)(local, local.exports, require);
const { projectContribution } = local.exports;
assert.equal(typeof projectContribution, 'function');

let state = seed;
const random = () => {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return state / 2 ** 32;
};
const integer = max => Math.floor(random() * max);
const scenarios = [];
const add = (equity, bond, cash, deposit, vix = 20, drawdown = 0) =>
  scenarios.push({ equity, bond, cash, deposit, vix, drawdown });
// Hand edges: zero/one cent, half-cent holdings, exact band boundary, no inflow,
// excess cash, cash shortfall, extreme VIX and canceling/saturated overlays.
for (const deposit of [0, .01, .03, .05, 1, 1000]) {
  add(0, 0, 0, deposit);
  add(.005, .015, .025, deposit);
  add(72000, 18000, 10000, deposit);
  add(90000, 0, 0, deposit);
  add(0, 0, 100000, deposit);
}
add(670, 170, 110, 50);
add(675, 165, 110, 50);
for (const vix of [1, 15, 19.999, 20, 20.001, 25, 80]) {
  for (const drawdown of [0, .04, .2, 1]) add(72000, 18000, 10000, 1000, vix, drawdown);
}
for (let i = 0; i < count; i++) {
  // Include raw marked holdings with fractions of a cent and rounded balances.
  const amount = () => i % 2 ? integer(100000000) / 100 : random() * 1000000;
  add(i % 13 ? amount() : 0, i % 17 ? amount() : 0, i % 11 ? amount() : 0,
    i % 19 ? integer(10000000) / 100 : 0, 1 + random() * 99, random());
}
const cases = scenarios.flatMap(s => ['bands', 'bounded'].map(strategy => ({ strategy, ...s })));
const python = spawnSync(process.env.PYTHON ?? 'python3', ['-B', '-c', `
import json, sys
sys.path.insert(0, sys.argv[1])
from policies import orders
cases = json.load(sys.stdin)
print(json.dumps([orders(**case, month=1, step=1, initial=100000,
                         band=5, center=20) for case in cases]))
`, __dirname], { input: JSON.stringify(cases), encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
if (python.error) throw python.error;
assert.equal(python.status, 0, python.stderr);
const actual = JSON.parse(python.stdout);
assert.equal(actual.length, cases.length);
for (let i = 0; i < cases.length; i++) {
  const s = cases[i];
  const account = {
    id: 'study', name: 'Study', wrapper: 'taxable',
    amounts: { equity: s.equity, bond: s.bond, cash: s.cash, crypto: 0 },
    cashPercent: 10, floor: 0, cap: 0, speculative: 0, reserve: false,
    policy: { weights: { equity: 80, bond: 20, crypto: 0 }, band: 5, excluded: [] },
  };
  const overlay = s.strategy === 'bounded' ? { vix: s.vix, drawdown: s.drawdown } : {};
  const result = projectContribution({ account, deposit: s.deposit, ...overlay });
  const expected = [result.changes.equity, result.changes.bond, 0];
  assert.deepEqual(actual[i], expected, `Case ${i}, seed ${seed}: ${JSON.stringify(s)}`);
  assert(result.changes.equity >= 0 && result.changes.bond >= 0);
  assert.equal(Math.round(result.changes.equity * 100) + Math.round(result.changes.bond * 100)
    + Math.round(result.changes.cash * 100), Math.round(s.deposit * 100));
}
console.log(`PASS: ${cases.length} exact Python/TS order comparisons (${count} random scenarios, seed ${seed}).`);
console.log('Slice: 80/20/0, 10% cash, band 5, neutral VIX 20, drawdown, one account, no floor.');
