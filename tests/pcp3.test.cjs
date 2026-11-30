const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

test('PCP3 semana 13 usa o rateio por cor, as vendas diárias e as compras registradas no Access', () => {
  const context = vm.createContext({ structuredClone });
  for (const file of ['scenarios.js', 'engine.js']) {
    vm.runInContext(readFileSync(join(__dirname, '..', file), 'utf8'), context, { filename: file });
  }
  const LSSP = vm.runInContext('LSSP', context);
  const game = LSSP.create(3, 'Semana 13', 42);
  const forecast = [1148, 1173, 978];
  const decision = {
    ...LSSP.defaults(game),
    forecast,
    futureForecast: Array.from({ length: 5 }, () => forecast).flat(),
    cards: [5, 2, 3, 3, 5, 2, 3, 3, 4],
    fixedCards: [4, 4, 4],
    rawCards: [44, 44, 32],
    saturday: true
  };
  const plan = LSSP.orderPlan(game, decision);
  assert.deepEqual([...plan.predicted], [574, 230, 344, 352, 586, 235, 293, 293, 392]);
  assert.deepEqual(Array.from(LSSP.purchasing(game, decision, plan), row => row.order), [0, 0, 0, 1080, 1920]);
  const after = LSSP.simulate(game, decision, { observedDemand: [530, 212, 318, 306, 510, 205, 323, 323, 432] });
  const record = after.records[0];
  assert.deepEqual([...record.sold], [530, 210, 320, 305, 510, 205, 325, 325, 430]);
  assert.equal(record.finance.revenue, 231600);
  assert.equal(record.finance.regular, 8250);
  assert.equal(record.finance.penalty, 0);
});

test('PCP3 conserva os cartões até a conclusão e calcula o setup dos jets por dia', () => {
  const context = vm.createContext({ structuredClone });
  for (const file of ['scenarios.js', 'engine.js']) {
    vm.runInContext(readFileSync(join(__dirname, '..', file), 'utf8'), context, { filename: file });
  }
  const LSSP = vm.runInContext('LSSP', context);
  const initial = LSSP.create(3, 'Semana 13', 42);
  const forecast = [1148, 1173, 978];
  const d = {
    ...LSSP.defaults(initial),
    forecast,
    futureForecast: Array.from({ length: 5 }, () => forecast).flat(),
    cards: [5, 2, 3, 3, 5, 2, 3, 3, 4],
    fixedCards: [4, 4, 4],
    rawCards: [44, 44, 32]
  };
  const next = LSSP.simulate(initial, d, { observedDemand: [530, 212, 318, 306, 510, 205, 323, 323, 432] });
  const r = next.records[0];
  assert.equal(r.kanban.length, 105);
  const blue = r.kanban.filter(row => row.kind === 'OA' && row.item === 1);
  // Histórico gravado no Access: supermercado, quadro, emitidos e concluídos.
  assert.deepEqual(Array.from(blue, row => [row.supermarket, row.board, row.issued, row.completed]), [
    [2, 0, 0, 0], [1, 1, 1, 0], [2, 0, 0, 1], [1, 1, 1, 0], [2, 0, 0, 1], [2, 0, 0, 0], [2, 0, 0, 0]
  ]);
  assert.equal(blue[1].inProduction, 1);
  assert.equal(blue[2].inProduction, 0);
  assert.equal(r.daily[5].sold, 0);
  const jet = r.orders.find(row => row.stage === 1 && row.label.includes('Colmeia · Azul'));
  const rama = r.orders.find(row => row.stage === 2 && row.orderId === jet.orderId);
  assert.equal(jet.day, 1);
  assert.equal(rama.day, 2);

  const piquetJet = r.orders.find(row => row.stage === 1 && row.label.includes('Piquet · Branca'));
  const piquetRama = r.orders.find(row => row.stage === 2 && row.orderId === piquetJet.orderId);
  assert.equal(piquetJet.issuedDay, 1);
  assert.equal(piquetJet.day, 2);
  assert.equal(piquetRama.issuedDay, 1);
  assert.equal(piquetRama.endDay, 2);
  const piquet = r.kanban.filter(row => row.kind === 'OA' && row.item === 3);
  assert.equal(piquet[1].issued, 1);
  assert.equal(piquet[1].inProduction, 1);
  assert.equal(piquet[1].completed, 0);
  assert.equal(piquet[1].stock, initial.products[3] - 61);
  assert.equal(piquet[2].completed, 1);
  assert.equal(piquet[2].stock, piquet[1].stock - 61 + piquetJet.kg);
  const piquetFixing = r.kanban.find(row => row.kind === 'OF' && row.item === 1 && row.day === 1);
  const piquetIssued = r.kanban.filter(row => row.kind === 'OA' && row.item >= 3 && row.item <= 5 && row.day === 1);
  const piquetConsumed = LSSP.sum(piquetIssued.map(row => row.issued * 120));
  assert.equal(piquetFixing.stock, initial.fixed[1] + piquetFixing.completed * 120 - piquetConsumed);

  const jets = r.orders.filter(row => row.stage === 1);
  const previousByJet = new Map();
  let purgesAfterDye = 0;
  let overnightColorChanges = 0;
  for (const operation of jets) {
    const [kind, family, colorOrJet, finishingJet] = operation.label.split(' · ');
    const machine = finishingJet ?? colorOrJet;
    const color = kind === 'OA' ? colorOrJet : null;
    const previous = previousByJet.get(machine);
    const differentColor = previous?.color != null && previous.color !== color;
    const sameDay = previous?.day === operation.day;
    if (differentColor && sameDay && kind === 'OF') purgesAfterDye++;
    if (differentColor && !sameDay && kind === 'OA') overnightColorChanges++;
    const processHours = kind === 'OF' ? (family === 'Maxim' ? 1.5 : 1) :
      { Colmeia: 3, Piquet: 3.5, Maxim: 4 }[family];
    assert.equal(operation.hours, processHours + (differentColor && sameDay ? 2 : 0.5), operation.label);
    previousByJet.set(machine, { day: operation.day, color });
  }
  assert(purgesAfterDye > 0);
  assert(overnightColorChanges > 0);

  assert(next.products.every((kg, i) => kg === initial.products[i] + r.produced[i] - r.sold[i]));
});

test('PCP3 semana 14 reordena a fixação a cada emissão e agrupa as compras emergenciais por insumo', () => {
  const context = vm.createContext({ structuredClone });
  for (const file of ['scenarios.js', 'engine.js']) {
    vm.runInContext(readFileSync(join(__dirname, '..', file), 'utf8'), context, { filename: file });
  }
  const LSSP = vm.runInContext('LSSP', context);
  const game = {
    ...LSSP.create(3, 'Semana 14', 42),
    period: 14,
    products: [550, 270, 400, 415, 690, 275, 395, 395, 530],
    materials: [6, 6, 8, 820, 220],
    arrivals: [[0, 0], [0, 0], [0, 0], [2220, 1080], [1380, 1920]]
  };
  const forecast = [1148, 1173, 978];
  const decision = {
    ...LSSP.defaults(game),
    forecast,
    futureForecast: Array.from({ length: 5 }, () => forecast).flat(),
    cards: [5, 2, 3, 3, 5, 2, 3, 3, 4],
    fixedCards: [4, 4, 4],
    rawCards: [44, 44, 32]
  };
  const next = LSSP.simulate(game, decision, { observedDemand: [615, 246, 369, 344, 572, 229, 308, 308, 409] });
  const record = next.records[0];
  const monday = record.orders.filter(row => row.stage === 1 && row.issuedDay === 1 && row.label.startsWith('OF · '));
  assert.deepEqual(Array.from(monday.slice(0, 4), row => row.label.split(' · ')[1]), ['Colmeia', 'Colmeia', 'Piquet', 'Maxim']);
  assert.equal(record.emergency.filter(kg => kg > 0).length, 4);
  assert.equal(record.finance.orderFees, 3000);
  assert.equal(record.finance.regular, 7890);
  assert.equal(record.finance.revenue, 245025);
});
