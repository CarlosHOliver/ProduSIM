const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const fixtures = require('./pcp2-access.json');

const context = vm.createContext({ structuredClone });
for (const file of ['scenarios.js', 'engine.js']) {
  vm.runInContext(readFileSync(join(__dirname, '..', file), 'utf8'), context, { filename: file });
}
const LSSP = vm.runInContext('LSSP', context);

for (const { week, opening, forecast, colors, releases } of fixtures) {
  test('PCP2 semana ' + week + ' reproduz o rateio e as liberações do Access', () => {
    const game = { ...LSSP.create(2, 'Teste de regressão', 42), ...opening, period: week };
    const decision = {
      ...LSSP.defaults(game),
      forecast: forecast[0],
      futureForecast: forecast.slice(1).flat()
    };
    const plan = LSSP.orderPlan(game, decision);

    assert.deepEqual(structuredClone(plan.periods.map(period => period.predicted)), colors);
    for (const stage of ['knitting', 'fixing', 'targets']) {
      assert.deepEqual(structuredClone(plan[stage]), releases[stage], stage);
    }
  });
}
