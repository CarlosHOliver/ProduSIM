const LSSP = (() => {
  const families = ['Colmeia', 'Piquet', 'Maxim'];
  const colors = ['Branca', 'Azul', 'Verde'];
  const modes = ['Planejamento estratégico', 'Produção empurrada · APS', 'Produção puxada · Kanban'];
  const sum = values => values.reduce((total, value) => total + value, 0);
  const roundLot = (value, lot) => Math.ceil(Math.max(0, value) / lot) * lot;
  const model = game => SCENARIOS[game.mode];
  const name = product => [families[product.f], colors[product.color - 1]].filter(Boolean).join(' · ');
  const companies = {
    pequena: { machines: [2, 5, 0], turns: [1, 1, 0], jet: 30, stock: 100 },
    media: { machines: [5, 3, 1], turns: [2, 2, 1], jet: 120, stock: 1000 },
    grande: { machines: [23, 3, 2], turns: [3, 3, 2], jet: 480, stock: 10000 }
  };
  function create(mode, group, seed = Date.now() >>> 0, company = 'media') {
    const data = SCENARIOS[mode];
    const enterprise = companies[company] ?? companies.media;
    const opening = mode === 2 ? data.accessOpening : null;
    return { mode, group, seed, period: 13, records: [], company,
      products: data.products.map((p, i) => opening ? opening.finished[i] : mode === 1 ? enterprise.stock : p.stock),
      materials: data.materials.map((m, i) => opening?.materials[i] ?? (mode === 1 ? enterprise.stock / (m.dye ? 10 : 1) : m.stock)),
      arrivals: data.materials.map((m, i) => [...(opening?.arrivals[i] ?? m.arrivals)]),
      raw: [...(opening?.raw ?? data.raw)], fixed: [...data.fixed],
      ...(opening ? { receipts: { period: 13, targets: [...opening.receipts], knitting: [0, 0, 0] } } : {}),
      machines: [...(mode === 1 ? enterprise.machines : companies.media.machines)] };
  }
  function baseline(game, period = game.period) {
    return model(game).params.map(p => Math.max(0, Math.round((p.A + p.B * (period - 1)) * p['IS' + ((period - 1) % 6 + 1)])));
  }
  function split(total, shares) {
    let allocated = 0;
    return shares.map((_, i) => {
      const cumulative = i === shares.length - 1 ? total : Math.round(total * sum(shares.slice(0, i + 1)));
      const quantity = cumulative - allocated;
      allocated = cumulative;
      return quantity;
    });
  }
  function mix(game, totals, shock = false) {
    if (game.mode === 1) return totals;
    return totals.flatMap((quantity, f) => {
      const row = model(game).params[f];
      return split(quantity, shock && f === 2 ? [.1, .1, .8] : [row.BRANCA, row.AZUL, row.VERDE]);
    });
  }
  function horizon(game) {
    return Array.from({ length: game.mode === 1 ? Math.max(0, 25 - game.period) : 6 }, (_, i) => game.period + i);
  }
  function defaults(game) {
    const periods = horizon(game);
    const enterprise = companies[game.company] ?? companies.media;
    const current = game.schedule?.[game.period] ?? {};
    const forecast = current.forecast ?? baseline(game);
    const planned = current.planned ?? model(game).products.map(() => null);
    const purchases = current.purchases ?? model(game).materials.map(() => 0);
    return { forecast, planned, purchases, turns: game.settings?.turns ?? enterprise.turns,
      outsource: [0, 0, game.company === 'pequena' && !game.machines[2] ? 70 : 0], investment: [0, 0, 0], market: game.settings?.market ?? 3, saturday: game.mode !== 1,
      priority: game.settings?.priority ?? (game.mode === 2 ? 'classic' : 'due'), coverage: game.settings?.coverage ?? 5,
      safety: game.settings?.safety ?? 10, lookahead: game.settings?.lookahead ?? 1,
      cards: game.settings?.cards ?? planned.map(() => null),
      fixedCards: game.settings?.fixedCards ?? families.map(() => null),
      rawCards: game.settings?.rawCards ?? families.map(() => null), dyeSafety: game.settings?.dyeSafety ?? 0,
      futureForecast: periods.slice(1).flatMap(period => game.schedule?.[period]?.forecast ?? baseline(game, period)),
      futurePlanned: periods.slice(1).flatMap(period => game.schedule?.[period]?.planned ?? [...planned.map(() => null)]),
      futurePurchases: periods.slice(1).flatMap(period => game.schedule?.[period]?.purchases ?? [...purchases.map(() => 0)]) };
  }
  function forecastRows(game, decision) {
    return horizon(game).map((period, i) => i ? families.map((_, f) =>
      decision.futureForecast?.[(i - 1) * 3 + f] ?? baseline(game, period)[f]) : decision.forecast);
  }
  function forecastMix(data, row) {
    // A previsão do Access arredonda empates de meio quilo para o inteiro par.
    const roundColor = kg => kg % 2 === .5 ? Math.floor(kg) : Math.round(kg);
    return row.flatMap((kg, family) => {
      const mix = data.params[family];
      const white = roundColor(kg * mix.BRANCA);
      const blue = roundColor(kg * mix.AZUL);
      return [white, blue, kg - white - blue];
    });
  }
  function pushPlan(game, decision) {
    const data = model(game);
    const receipts = game.receipts ?? { targets: data.products.map(() => 0), knitting: [0, 0, 0] };
    const safety = data.accessOpening.safety;
    const demand = forecastRows(game, decision).map(row => forecastMix(data, row));
    let balance = game.products.map((stock, i) => stock - receipts.targets[i]);
    const finished = demand.map((predicted, i) => {
      const incoming = predicted.map((kg, j) => {
        if (!i) return receipts.targets[j];
        const manual = i === 1 ? decision.planned[j] : null;
        return manual ?? roundLot(kg + safety - balance[j], 120);
      });
      balance = predicted.map((kg, j) => balance[j] + incoming[j] - kg);
      return { predicted, incoming, projectedStock: balance };
    });
    let fixed = [...game.fixed];
    let raw = [...game.raw];
    const periods = finished.map((row, i) => {
      const targets = [...(finished[i + 1]?.incoming ?? row.incoming)];
      const familyTargets = families.map((_, f) => sum(targets.filter((__, j) => data.products[j].f === f)));
      const fixing = familyTargets.map((kg, f) => roundLot(kg + data.accessOpening.fixedSafety[f] - fixed[f], 120));
      const nextDemand = finished[i + 2]?.incoming ?? targets;
      const nextFix = families.map((_, f) => sum(nextDemand.filter((__, j) => data.products[j].f === f)));
      const knitting = fixing.map((kg, f) =>
        roundLot(nextFix[f] + data.accessOpening.rawSafety[f] - (raw[f] - kg), 30));
      const needs = data.materials.map((m, j) => m.dye
        ? sum(targets.filter((_, k) => data.products[k].color === m.color)) * .02
        : sum(knitting.map((kg, f) => kg * data.yarn[f][j])));
      fixed = fixed.map((kg, f) => kg + fixing[f] - familyTargets[f]);
      raw = raw.map((kg, f) => kg + knitting[f] - fixing[f]);
      return { ...row, targets, fixing, knitting, needs };
    });
    return { ...periods[0], periods, receipts };
  }
  function orderPlan(game, decision) {
    if (game.mode === 2) return pushPlan(game, decision);
    const data = model(game);
    const estimates = forecastRows(game, decision).map(row => game.mode === 3 ? forecastMix(data, row) : row);
    const predicted = estimates[0];
    const average = values => sum(values) / values.length;
    const window = estimates.slice(0, decision.lookahead ?? 1);
    const averageSku = predicted.map((_, i) => average(window.map(row => row[i])));
    const averageFamily = families.map((_, f) => sum(averageSku.filter((__, i) => data.products[i].f === f)));
    const dimension = (kg, lot) => Math.ceil(kg / 5 / lot * decision.coverage * (1 + decision.safety / 100));
    const calculated = averageSku.map(kg => dimension(kg, 120));
    const cards = calculated.map((count, i) => decision.cards[i] ?? count);
    const fixedCalculated = averageFamily.map(kg => dimension(kg, 120));
    const rawCalculated = averageFamily.map(kg => dimension(kg, 30));
    const fixedGoal = fixedCalculated.map((count, f) => (decision.fixedCards?.[f] ?? count) * 120);
    const rawGoal = rawCalculated.map((count, f) => (decision.rawCards?.[f] ?? count) * 30);
    const goals = cards.map(count => count * 120);
    let finished = [...game.products];
    let fixedStock = [...game.fixed];
    let rawStock = [...game.raw];
    const periods = estimates.map((demand, period) => {
      const pull = game.mode === 3;
      const lots = game.mode !== 1;
      const planned = !period ? decision.planned : !pull ? (decision.futurePlanned ?? []).slice((period - 1) * data.products.length, period * data.products.length) : [];
      const targets = demand.map((kg, i) => {
        const net = kg + (pull ? goals[i] : 0) - finished[i];
        return (!pull ? planned[i] : null) ?? roundLot(net, lots ? 120 : 1);
      });
      const familyTargets = families.map((_, f) => sum(targets.filter((__, i) => data.products[i].f === f)));
      const fixing = familyTargets.map((kg, f) => roundLot(kg + (pull ? fixedGoal[f] : 0) - fixedStock[f], lots ? 120 : 1));
      const knitting = fixing.map((kg, f) => roundLot(kg + (pull ? rawGoal[f] : 0) - rawStock[f], lots ? 30 : 1));
      const needs = data.materials.map((m, j) => m.dye
        ? sum(targets.filter((_, i) => !lots || data.products[i].color === m.color)) * .02
        : sum(knitting.map((kg, f) => kg * data.yarn[f][j])));
      finished = finished.map((stock, i) => Math.max(0, stock + targets[i] - demand[i]));
      fixedStock = fixedStock.map((stock, f) => stock + fixing[f] - familyTargets[f]);
      rawStock = rawStock.map((stock, f) => stock + knitting[f] - fixing[f]);
      return { predicted: demand, targets, fixing, knitting, needs, projectedStock: finished };
    });
    return { ...periods[0], periods, calculated, cards, goals, fixedGoal, rawGoal, fixedCalculated, rawCalculated };
  }
  function capacity(game, decision, plan) {
    const { process, knit } = model(game);
    const weighted = (quantities, rates) => sum(quantities.map((kg, i) => kg * rates[i]));
    const frameHours = weighted(plan.fixing, process.fix) + weighted(plan.targets, process.finish);
    if (game.mode === 1) {
      const [looms, jets, frames] = game.machines;
      const jet = (companies[game.company] ?? companies.media).jet;
      return {
        load: [weighted(plan.knitting, knit) * 1.1 + (sum(plan.knitting) ? looms : 0),
          sum(plan.targets) * (1.1 + decision.market / 15),
          frameHours * 1.25],
        available: [looms * decision.turns[0] * 140 + decision.outsource[0],
          jets * decision.turns[1] * (22400 / 6) * (jet / 120) + decision.outsource[1],
          frames * decision.turns[2] * 140 + decision.outsource[2]]
      };
    }
    const days = decision.saturday ? 6 : 5;
    return { load: [weighted(plan.knitting, knit),
      (weighted(plan.fixing, process.purge) + weighted(plan.targets, process.dye) + .5 * (sum(plan.fixing) + sum(plan.targets))) / 120,
      frameHours * 1.1],
    available: [5 * 14 * days, 3 * 14 * days, 7 * days] };
  }
  function materialOpening(game, index) {
    const stock = game.materials[index];
    return game.mode === 2 ? Math.round(stock) : stock;
  }
  function purchasing(game, decision, plan) {
    return model(game).materials.map((m, i) => {
      const need = plan.needs[i];
      const arrivals = game.arrivals[i];
      const future = plan.periods.slice(1, 5);
      const average = future.length ? sum(future.map(period => period.needs[i])) / future.length : need;
      const point = average * m.lead + (m.dye ? decision.dyeSafety : m.safety);
      const opening = materialOpening(game, i);
      const expected = opening + arrivals[0] - need;
      // Faltas antes da chegada são cobertas por emergência, sem carregar estoque negativo para o MRP.
      let balance = opening;
      for (let offset = 0; offset < m.lead; offset++) {
        balance = Math.max(0, balance + (arrivals[offset] ?? 0) - plan.periods[offset].needs[i]);
      }
      const suggested = game.mode === 1 ? roundLot(-expected, 1) :
        m.dye ? roundLot(point - Math.max(0, expected), 10) :
          roundLot(plan.periods[m.lead].needs[i] + m.safety - balance, m.lot);
      return { point, expected, suggested, order: game.mode !== 1 && !m.dye ? suggested : decision.purchases[i] };
    });
  }
  // Os horários são minutos no calendário semanal. Cada máquina tem seu próprio turno.
  const shiftStart = 5 * 60;
  const shiftEnds = [19 * 60, 19 * 60, 12 * 60];
  const machineCounts = [5, 3, 1];
  const minuteDay = 1440;
  const orderLabel = (row, data) => row.kind === 'OM' ? 'OM · ' + families[row.item] :
    row.kind === 'OF' ? 'OF · ' + families[row.item] : 'OA · ' + name(data.products[row.item]);
  function apsLots(data, row) {
    const { kind, item, kg } = row;
    if (kind === 'OM') return { family: item, process: kg * data.knit[item] * 60, key: item };
    if (kind === 'OF') return { family: item, process: kg / 120 * data.process.purge[item] * 60,
      frame: kg * data.process.fix[item] * 60, key: 'purga' };
    return { family: data.products[item].f, process: kg / 120 * data.process.dye[item] * 60,
      frame: kg * data.process.finish[item] * 60, key: data.products[item].color };
  }
  function apsSetup(stage, previous, entry) {
    if (stage === 2) return 6;
    if (stage === 1) return typeof previous === 'number' && typeof entry.key === 'number' && previous !== entry.key ? 120 : 30;
    if (previous === entry.key) return 0;
    return previous === undefined || previous < 2 && entry.key < 2 ? 15 : 120;
  }
  const roundMinute = value => Math.round(value * 1000) / 1000;
  function loomEnd(at, minutes) {
    const day = Math.floor(at / minuteDay);
    const shift = shiftEnds[0] - shiftStart;
    const working = roundMinute(at - day * minuteDay - shiftStart + minutes);
    const offset = Math.max(0, Math.ceil(working / shift) - 1);
    return roundMinute((day + offset) * minuteDay + shiftStart + working - offset * shift);
  }
  function loomLots(op) {
    const lots = op.row.kg / 30;
    return Array.from({ length: lots }, (_, i) => ({
      at: loomEnd(op.at, op.setup + (i + 1) * op.duration / lots), kg: 30
    }));
  }
  function apsTimeline(game, decision, agenda, plan = orderPlan(game, decision)) {
    const data = model(game);
    const days = decision.saturday ? 6 : 5;
    const available = { OM: plan.knitting, OF: plan.fixing, OA: plan.targets };
    const allocated = Object.fromEntries(Object.entries(available).map(([kind, values]) => [kind, values.map(() => 0)]));
    const operations = [];
    const errors = [];
    const error = (i, text) => errors.push('Ordem ' + (i + 1) + ': ' + text);
    agenda.forEach((row, i) => {
      const { kind, item, kg, machine, day, start, frameDay, frameStart } = row;
      if (!Object.hasOwn(available, kind) || !Number.isInteger(item) || item < 0 || item >= available[kind].length) {
        error(i, 'tipo ou item inválido.');
        return;
      }
      const lot = kind === 'OM' ? 30 : 120;
      if (!Number.isInteger(kg) || kg <= 0 || kg % lot) {
        error(i, 'a quantidade deve ser múltipla de ' + lot + ' kg.');
        return;
      }
      allocated[kind][item] += kg;
      if (allocated[kind][item] > available[kind][item]) error(i, 'a quantidade programada ultrapassa o total liberado para este item.');
      const stage = kind === 'OM' ? 0 : 1;
      const entry = apsLots(data, row);
      const add = (stage, machine, day, start, duration) => {
        if (![machine, day].every(Number.isInteger) || !Number.isFinite(start) || machine < 0 || machine >= machineCounts[stage] ||
            day < 0 || day >= days || start < shiftStart || start >= shiftEnds[stage]) {
          error(i, 'recurso ou horário fora do turno.');
          return;
        }
        operations.push({ i, row, stage, machine, day, start, duration, entry, at: day * minuteDay + start });
      };
      add(stage, machine, day, start, entry.process);
      if (stage === 1) add(2, 0, frameDay, frameStart, entry.frame);
    });
    operations.sort((a, b) => a.at - b.at || a.stage - b.stage || a.i - b.i);
    const last = new Map();
    const previousStage = new Map();
    for (const op of operations) {
      const key = op.stage + ':' + op.machine;
      const prev = last.get(key);
      op.setup = apsSetup(op.stage, prev?.entry.key, op.entry);
      op.end = op.stage === 0 ? loomEnd(op.at, op.setup + op.duration) : roundMinute(op.at + op.setup + op.duration);
      const limit = (op.stage === 0 ? days - 1 : op.day) * minuteDay + shiftEnds[op.stage];
      if (op.end > limit) error(op.i, 'a operação incluindo setup termina após o turno disponível.');
      if (prev && op.at < prev.end) error(op.i, 'há sobreposição no mesmo recurso.');
      last.set(key, op);
      if (op.stage === 1) previousStage.set(op.i, op);
      if (op.stage === 2 && (!previousStage.has(op.i) || previousStage.get(op.i).end > op.at)) {
        error(op.i, 'a rama precisa começar depois do término no jet.');
      }
    }
    const rawAvailable = [...game.raw];
    const fixedAvailable = [...game.fixed];
    const finishedForWeekdaySales = data.products.map(() => 0);
    for (const op of operations) {
      if (op.stage === 0) rawAvailable[op.entry.family] += op.row.kg;
      // O acabamento de sábado fica para o próximo recebimento.
      if (op.stage === 2 && op.row.kind === 'OA' && op.day < 5) finishedForWeekdaySales[op.row.item] += op.row.kg;
    }
    const events = operations.flatMap(op => [{ at: op.at, end: false, op, kg: op.row.kg },
      ...(op.stage === 0 ? loomLots(op).map(lot => ({ ...lot, end: true, op })) :
        [{ at: op.end, end: true, op, kg: op.row.kg }])])
      .sort((a, b) => a.at - b.at || Number(b.end) - Number(a.end));
    if (!errors.length) for (const { end, op, kg } of events) {
      const { kind } = op.row;
      const f = op.entry.family;
      if (end && op.stage === 2 && kind === 'OF') fixedAvailable[f] += kg;
      if (end || op.stage !== 1) continue;
      if (kind === 'OF') {
        // Uma OF pode requisitar malha crua de uma OM emitida na mesma semana.
        rawAvailable[f] -= kg;
        if (rawAvailable[f] < 0) error(op.i, 'falta malha crua mesmo com as ordens da semana.');
      } else {
        fixedAvailable[f] -= kg;
        if (fixedAvailable[f] < 0) error(op.i, 'falta malha fixada no início do jet.');
      }
    }
    const unassigned = Object.fromEntries(Object.entries(available).map(([kind, values]) =>
      [kind, values.map((kg, i) => Math.max(0, kg - allocated[kind][i]))]));
    return { operations, events, errors: [...new Set(errors)], unassigned, finishedForWeekdaySales };
  }
  function buildAgenda(game, decision, plan, reuseOverflow) {
    const data = model(game);
    const days = decision.saturday ? 6 : 5;
    const slots = machineCounts.map(count => Array.from({ length: count }, () => null));
    const agenda = [];
    const stock = {
      raw: game.raw.map(kg => [{ kg, at: 0 }]),
      fixed: game.fixed.map(kg => [{ kg, at: 0 }])
    };
    const ready = (entries, kg) => {
      let accumulated = 0;
      for (const entry of [...entries].sort((a, b) => a.at - b.at)) {
        accumulated += entry.kg;
        if (accumulated >= kg) return entry.at;
      }
      return Infinity;
    };
    const use = (entries, kg, at) => {
      for (const entry of entries) {
        if (entry.at > at) continue;
        const used = Math.min(entry.kg, kg);
        entry.kg -= used;
        kg -= used;
        if (!kg) break;
      }
    };
    function slot(stage, machine, entry, duration, earliest) {
      const prev = slots[stage][machine];
      const setup = apsSetup(stage, prev?.key, entry);
      let at = Math.max(earliest, prev?.end ?? 0);
      for (let day = Math.floor(at / minuteDay); day < days; day++) {
        const start = Math.max(shiftStart, at - day * minuteDay);
        const atStart = day * minuteDay + start;
        const end = stage === 0 ? loomEnd(atStart, setup + duration) : roundMinute(atStart + setup + duration);
        if (start < shiftEnds[stage] && end <= (stage === 0 ? days - 1 : day) * minuteDay + shiftEnds[stage]) return { day, start, end, key: entry.key, machine };
        at = (day + 1) * minuteDay + shiftStart;
      }
      return null;
    }
    function schedule(kind, item, requested) {
      let kg = kind === 'OM' ? Math.min(requested, 930) : 120;
      const stage = kind === 'OM' ? 0 : 1;
      const preferred = kind === 'OA' ? data.products[item].color - 1 : item;
      const rank = machine => {
        if (machine === preferred) return 0;
        if (machine < 3) return 3;
        // Um tear de apoio já ocupado pode receber a próxima ordem, se houver tempo para o setup e a produção.
        return reuseOverflow && slots[0][machine] ? 1 : 2;
      };
      while (kg > 0) {
        const row = { kind, item, kg };
        const entry = apsLots(data, row);
        const inventory = stock[kind === 'OF' ? 'raw' : 'fixed'][entry.family];
        const earliest = stage === 0 ? 0 : ready(inventory, kg);
        const options = slots[stage].map((_, machine) => slot(stage, machine, entry, entry.process, earliest));
        options.sort((a, b) => (a ? rank(a.machine) : 4) - (b ? rank(b.machine) : 4) || (a?.end ?? 0) - (b?.end ?? 0));
        for (const primary of options.filter(Boolean)) {
          const frame = stage === 1 ? slot(2, 0, entry, entry.frame, primary.end) : null;
          if (stage === 1 && !frame) continue;
          const start = primary.day * minuteDay + primary.start;
          const setup = apsSetup(stage, slots[stage][primary.machine]?.key, entry);
          slots[stage][primary.machine] = primary;
          if (frame) slots[2][0] = frame;
          agenda.push({ ...row, machine: primary.machine, day: primary.day, start: primary.start,
            frameDay: frame?.day ?? primary.day, frameStart: frame?.start ?? shiftStart });
          if (kind === 'OM') stock.raw[item].push(...loomLots({ row, at: start, setup, duration: entry.process }));
          else use(inventory, kg, start);
          if (kind === 'OF') stock.fixed[item].push({ kg, at: frame.end });
          return kg;
        }
        kg -= kind === 'OM' ? 30 : 120;
      }
      return 0;
    }
    for (const [kind, values] of [['OM', plan.knitting], ['OF', plan.fixing], ['OA', plan.targets]]) {
      const items = values.map((_, i) => i);
      if (kind === 'OA' && decision.priority === 'short') items.sort((a, b) => values[a] - values[b]);
      if (kind === 'OA' && decision.priority === 'due') items.sort((a, b) =>
        (game.products[a] - plan.predicted[a] / 5) - (game.products[b] - plan.predicted[b] / 5));
      if (kind === 'OA' && decision.priority === 'setup') items.sort((a, b) => data.products[a].color - data.products[b].color);
      const remaining = [...values];
      let assigned;
      do {
        assigned = 0;
        for (const i of items) {
          if (remaining[i] <= 0) continue;
          let kg;
          do {
            kg = schedule(kind, i, remaining[i]);
            remaining[i] -= kg;
            assigned += kg;
          } while (kind === 'OM' && kg > 0 && remaining[i] > 0);
        }
      } while (kind !== 'OM' && assigned > 0);
    }
    return agenda;
  }
  function autoAgenda(game, decision, plan = orderPlan(game, decision)) {
    const consolidated = buildAgenda(game, decision, plan, true);
    const reference = buildAgenda(game, decision, plan, false);
    const preferred = apsTimeline(game, decision, consolidated, plan);
    const fallback = apsTimeline(game, decision, reference, plan);
    const keepsCoverage = Object.entries(preferred.unassigned).every(([kind, amounts]) =>
      amounts.every((amount, item) => amount <= fallback.unassigned[kind][item]));
    return !preferred.errors.length && keepsCoverage ? consolidated : reference;
  }
  function aps(game, decision, plan = orderPlan(game, decision)) {
    const agenda = decision.agenda ?? [];
    return { agenda, ...apsTimeline(game, decision, agenda, plan) };
  }
  function kanbanWeek(next, plan, days, { sales, consume, recordDay }) {
    const data = model(next);
    const slots = machineCounts.map(count => Array(count).fill(null));
    const stages = {
      OM: { lot: 30, goal: plan.rawGoal, stock: next.raw },
      OF: { lot: 120, goal: plan.fixedGoal, stock: next.fixed },
      OA: { lot: 120, goal: plan.goals, stock: next.products }
    };
    const pending = [];
    const kanban = [];
    const orders = [];
    const setupHours = [0, 0, 0];
    const used = new Set();
    const saturdayMachines = new Set();
    const produced = next.products.map(() => 0);
    let productionOrders = 0;

    function reserve(stage, machine, entry, duration, earliest, lastDay) {
      const previous = slots[stage][machine];
      let start = Math.max(earliest, previous?.end ?? 0);
      for (let day = Math.floor(start / minuteDay); day <= lastDay; day++) {
        start = Math.max(start, day * minuteDay + shiftStart);
        if (start < day * minuteDay + shiftEnds[stage]) {
          const previousToday = previous && Math.floor(previous.end / minuteDay) === day ? previous : null;
          // No PCP3, o primeiro lote do dia usa o setup básico do jet.
          const cleanJet = stage === 1 && typeof previousToday?.key === 'number' && previousToday.key !== entry.key;
          const setup = stage === 1 ? (cleanJet ? 120 : 30) : apsSetup(stage, previous?.key, entry);
          const end = stage === 0 ? loomEnd(start, setup + duration) : roundMinute(start + setup + duration);
          const limit = (stage === 0 ? days - 1 : day) * minuteDay + shiftEnds[stage];
          if (end <= limit) return { stage, machine, day, start, end, duration, setup, key: entry.key };
        }
        start = (day + 1) * minuteDay + shiftStart;
      }
      return null;
    }
    function register(row, operation, issueDay) {
      const { stage, machine, day, start, end, duration, setup } = operation;
      slots[stage][machine] = operation;
      setupHours[stage] += setup / 60;
      const endDay = Math.floor(end / minuteDay);
      for (let i = day; i <= endDay; i++) used.add(stage + ':' + machine + ':' + i);
      if (endDay === 5) saturdayMachines.add(stage + ':' + machine);
      const resource = stage === 0 ? 'Tear ' + (machine + 1) : stage === 1 ? 'Jet ' + (machine + 1) : 'Rama';
      orders.push({ orderId: productionOrders, issuedDay: issueDay + 1, day: day + 1, endDay: endDay + 1, stage, kg: row.kg, hours: (duration + setup) / 60,
        label: orderLabel(row, data) + ' · ' + resource, start: start - day * minuteDay, end: end - endDay * minuteDay });
    }
    function schedule(kind, item, requested, day) {
      const stage = kind === 'OM' ? 0 : 1;
      const first = day * minuteDay + shiftStart;
      const lastStartDay = Math.min(day + 1, days - 1);
      let kg = kind === 'OM' ? Math.min(requested, 120) : 120;
      while (kg > 0) {
        const row = { kind, item, kg };
        const entry = apsLots(data, row);
        const f = entry.family;
        if (kind === 'OF' && next.raw[f] < kg || kind === 'OA' && next.fixed[f] < kg) return 0;
        const candidates = slots[stage].map((_, m) => reserve(stage, m, entry, entry.process, first, lastStartDay))
          .filter(Boolean).sort((a, b) => a.day - b.day || (stage === 0 ?
            a.setup - b.setup || a.end - b.end : a.end - b.end || a.setup - b.setup));
        for (const primary of candidates) {
          const frame = stage === 1 ? reserve(2, 0, entry, entry.frame, primary.end, days - 1) : null;
          if (stage === 1 && !frame) continue;
          productionOrders++;
          register(row, primary, day);
          if (frame) register(row, frame, day);
          if (kind === 'OM') data.yarn[f].forEach((ratio, i) => consume(kg * ratio, i));
          if (kind === 'OF') next.raw[f] -= kg;
          if (kind === 'OA') {
            next.fixed[f] -= kg;
            consume(kg * .02, data.materials.findIndex(m => m.dye && m.color === data.products[item].color));
          }
          pending.push({ ...row, end: frame?.end ?? primary.end });
          return kg;
        }
        kg -= stages[kind].lot;
      }
      return 0;
    }
    const counts = () => Object.fromEntries(Object.entries(stages).map(([kind, stage]) =>
      [kind, stage.goal.map(() => 0)]));
    function countPending() {
      const kilos = counts();
      for (const row of pending) kilos[row.kind][row.item] += row.kg;
      return kilos;
    }
    function openCards(kind, item, inProduction) {
      const { lot, goal, stock } = stages[kind];
      return Math.max(0, goal[item] / lot - Math.floor(stock[item] / lot) - inProduction[kind][item] / lot);
    }
    function recordCards(day, board, issued, completed) {
      const remaining = countPending();
      for (const [kind, stage] of Object.entries(stages)) {
        stage.goal.forEach((goal, item) => {
          kanban.push({ day, kind, item, target: goal / stage.lot, stock: stage.stock[item],
            supermarket: Math.floor(stage.stock[item] / stage.lot), board: board[kind][item], issued: issued[kind][item],
            completed: completed[kind][item], inProduction: remaining[kind][item] / stage.lot });
        });
      }
    }
    recordCards(0, counts(), counts(), counts());
    for (let day = 0; day < days; day++) {
      const [wanted, sold] = sales(day);
      const openingProduction = countPending();
      const board = counts();
      const issued = counts();
      const completed = counts();
      const finishOrder = stages.OA.stock.map((_, i) => i).sort((a, b) => next.products[a] - next.products[b]);
      finishOrder.forEach(i => { board.OA[i] = openCards('OA', i, openingProduction); });

      // O consumo esperado no acabamento abre necessidades de fixação antes de disputar os mesmos recursos.
      const expectedUse = families.map((_, f) => sum(board.OA.filter((__, i) => data.products[i].f === f)) * 120);
      families.forEach((_, f) => {
        const available = Math.min(next.fixed[f], expectedUse[f]);
        board.OF[f] = Math.max(0, Math.ceil((plan.fixedGoal[f] + available - next.fixed[f] - openingProduction.OF[f]) / 120));
      });
      for (const [kind, items] of [['OF', families.map((_, f) => f)], ['OA', finishOrder], ['OM', families.map((_, f) => f)]]) {
        if (kind === 'OM') items.forEach(i => { board.OM[i] = openCards('OM', i, openingProduction); });
        const remaining = i => board[kind][i] - issued[kind][i];
        let assigned;
        do {
          assigned = false;
          // Recalcula a prioridade de fixação a cada cartão emitido.
          const queue = kind === 'OF' ? [...items].sort((a, b) => remaining(b) - remaining(a) || a - b) : items;
          for (const i of queue) {
            if (remaining(i) <= 0) continue;
            const kg = schedule(kind, i, remaining(i) * stages[kind].lot, day);
            issued[kind][i] += kg / stages[kind].lot;
            if (kg > 0) {
              assigned = true;
              if (kind === 'OF') break;
            }
          }
        } while (assigned);
      }
      const endOfDay = (day + 1) * minuteDay;
      for (let i = pending.length - 1; i >= 0; i--) {
        const { kind, item, kg, end } = pending[i];
        if (end >= endOfDay) continue;
        stages[kind].stock[item] += kg;
        completed[kind][item] += kg / stages[kind].lot;
        if (kind === 'OA') produced[item] += kg;
        pending.splice(i, 1);
      }
      recordCards(day + 1, board, issued, completed);
      recordDay(day, wanted, sold);
    }
    const idleLooms = slots[0].filter((_, machine) =>
      !Array.from({ length: 5 }, (_, day) => used.has('0:' + machine + ':' + day)).some(Boolean)).length;
    let idleJetHours = 0;
    let idleFrameHours = 0;
    for (let day = 0; day < 5; day++) {
      idleJetHours += [0, 1, 2].filter(machine => !used.has('1:' + machine + ':' + day)).length * 14;
      if (!used.has('2:0:' + day)) idleFrameHours += 7;
    }
    return { orders, setupHours, saturdayMachines, productionOrders, kanban, produced, idleLooms, idleJetHours, idleFrameHours };
  }
  function simulate(game, decision, { projection = false, observedDemand } = {}) {
    if (game.period > 24) throw new Error('A simulação já foi concluída.');
    const data = model(game);
    const plan = orderPlan(game, decision);
    const cap = capacity(game, decision, plan);
    if (game.mode === 1 && cap.load.some((load, i) => load > cap.available[i] + .001)) {
      throw new Error('Ajuste a produção ou a capacidade antes de simular.');
    }
    const sequence = game.mode === 2 ? aps(game, decision, plan) : null;
    if (sequence?.errors.length) throw new Error(sequence.errors[0]);
    const next = structuredClone(game);
    const procurement = purchasing(game, decision, plan);
    const emergency = data.materials.map(() => 0);
    const purchases = procurement.map(row => row.order);
    const randomFactor = (key, width) => {
      const random = (Math.imul(game.seed ^ (game.period * 31 + key), 2654435761) >>> 0) / 4294967296;
      return 1 + (2 * random - 1) * width;
    };
    const demandBase = baseline(game).map((kg, f) => {
      const variation = 1 - data.params[f].IA;
      const event = game.mode === 1 ? 1 : game.period === 16 && f === 0 ? 1.2 : game.period === 20 && f === 1 ? .65 : 1;
      return Math.round(kg * randomFactor(f, variation) * event);
    });
    if (observedDemand && (observedDemand.length !== data.products.length ||
        !observedDemand.every(kg => Number.isSafeInteger(kg) && kg >= 0))) throw new Error('Demanda observada inválida.');
    const demand = observedDemand ?? (projection ? plan.predicted : mix(game, demandBase, game.mode !== 1 && game.period === 22));
    const sold = demand.map(() => 0);
    const lost = demand.map(() => 0);
    const produced = demand.map(() => 0);
    // Nos módulos semanais, o custo do fio entra quando o recebimento programado chega.
    const actualPurchases = game.mode !== 1
      ? data.materials.map((m, i) => m.dye ? purchases[i] : game.arrivals[i][0])
      : [...purchases];
    const loomWork = Array(5).fill(0);
    const saturdayMachines = new Set();
    let idleJetHours = 0;
    let idleFrameHours = 0;
    let productionOrders = 0;
    let kanban;
    let idleLooms;
    const advancedFinished = produced.map(() => 0);
    const advancedRaw = families.map(() => 0);
    const rawProduced = [0, 0, 0];
    const rawSpent = [0, 0, 0];
    const inventoryValueByDay = [];
    const setupHours = [0, 0, 0];
    const orders = [];
    const daily = [];
    const lots = game.mode !== 1;
    const days = lots ? (decision.saturday ? 6 : 5) : 1;
    const demandByDay = demand.map(kg => lots ? Array(5).fill(Math.round(kg / 5)) : [kg]);
    const targetRemaining = lots || projection ? [...plan.targets] : plan.targets.map((kg, i) => Math.round(kg * randomFactor(i + 3, .05)));
    const cull = value => Math.max(0, Math.round(value * 10000) / 10000);
    for (const [i, m] of data.materials.entries()) {
      next.materials[i] = materialOpening(game, i) + next.arrivals[i].shift();
      next.arrivals[i].push(0);
      if (!lots) {
        actualPurchases[i] = projection ? purchases[i] : Math.round(purchases[i] * randomFactor(i + 6, m.dye ? .15 : .10));
        next.materials[i] += actualPurchases[i];
      }
      else if (!m.dye) next.arrivals[i][m.lead - 1] += purchases[i];
    }
    function consume(quantity, i) {
      const shortage = cull(quantity - next.materials[i]);
      emergency[i] += shortage;
      next.materials[i] = cull(next.materials[i] - quantity);
    }
    function sales(day) {
      const perDay = demandByDay.map((values, i) => {
        const wanted = values[day] ?? 0;
        const available = Math.min(wanted, next.products[i]);
        next.products[i] -= available;
        const advance = sequence ? Math.min(wanted - available, sequence.finishedForWeekdaySales[i] - advancedFinished[i]) : 0;
        advancedFinished[i] += advance;
        const qty = available + advance;
        sold[i] += qty;
        lost[i] += wanted - qty;
        return { wanted, qty };
      });
      return [sum(perDay.map(row => row.wanted)), sum(perDay.map(row => row.qty))];
    }
    const pull = game.mode === 3;
    function inventoryValue() {
      return sum(next.products.map((kg, i) => Math.max(0, kg + (sequence ? produced[i] - advancedFinished[i] : 0)) * data.products[i].cost))
        + sum(next.raw.map((kg, i) => Math.max(0, kg) * [9, 10, 12][i]))
        + sum(next.fixed.map((kg, i) => kg * [18, 19, 21][i]));
    }
    function recordDay(day, wanted, qty) {
      inventoryValueByDay.push(inventoryValue());
      daily.push({ day: day + 1, wanted, sold: qty, lost: wanted - qty, stock: sum(next.products) });
    }
    if (sequence) {
      // O histórico do Access mede a abertura e os seis fechamentos diários.
      inventoryValueByDay.push(inventoryValue());
      productionOrders = sequence.agenda.length;
      const used = new Set();
      for (const op of sequence.operations) {
        const { row, stage, machine, day, start, setup, end } = op;
        const endDay = Math.floor(end / minuteDay);
        used.add(stage + ':' + machine + ':' + day);
        if (day < 5 && stage === 0) loomWork[machine] += end - op.at;
        if (endDay === 5) saturdayMachines.add(stage + ':' + machine);
        setupHours[stage] += setup / 60;
        orders.push({ day: day + 1, stage, kg: row.kg, hours: (setup + op.duration) / 60,
          label: orderLabel(row, data) + ' · ' + ['Tear ' + (machine + 1), 'Jet ' + (machine + 1), 'Rama'][stage],
          start, endDay: endDay + 1, end: end - endDay * minuteDay });
      }
      for (let day = 0; day < days; day++) {
        const [wanted, qty] = sales(day);
        for (const event of sequence.events) {
          const { at, end, op, kg } = event;
          if (Math.floor(at / minuteDay) !== day) continue;
          const { kind, item } = op.row;
          const f = op.entry.family;
          if (!end && op.stage === 0) data.yarn[f].forEach((ratio, j) => consume(kg * ratio, j));
          if (end && op.stage === 0) { next.raw[f] += kg; rawProduced[f] += kg; }
          if (!end && op.stage === 1 && kind === 'OF') {
            next.raw[f] -= kg;
            rawSpent[f] += kg;
          }
          if (!end && op.stage === 1 && kind === 'OA') {
            next.fixed[f] -= kg;
            consume(kg * .02, data.materials.findIndex(m => m.dye && m.color === data.products[item].color));
          }
          if (end && op.stage === 2) {
            if (kind === 'OF') next.fixed[f] += kg;
            else produced[item] += kg;
          }
        }
        if (day < 5) {
          idleJetHours += [0, 1, 2].filter(machine => !used.has('1:' + machine + ':' + day)).length * 14;
          if (!used.has('2:0:' + day)) idleFrameHours += 7;
        }
        recordDay(day, wanted, qty);
      }
      if (days === 5) inventoryValueByDay.push(inventoryValue());
      rawSpent.forEach((kg, f) => { advancedRaw[f] = Math.max(0, kg - game.raw[f]); });
      next.products = next.products.map((kg, i) => kg + produced[i] - advancedFinished[i]);
    } else if (pull) {
      inventoryValueByDay.push(inventoryValue());
      const week = kanbanWeek(next, plan, days, { sales, consume, recordDay });
      if (days === 5) inventoryValueByDay.push(inventoryValue());
      orders.push(...week.orders);
      setupHours.splice(0, 3, ...week.setupHours);
      produced.splice(0, produced.length, ...week.produced);
      week.saturdayMachines.forEach(machine => saturdayMachines.add(machine));
      productionOrders = week.productionOrders;
      idleJetHours = week.idleJetHours;
      idleFrameHours = week.idleFrameHours;
      idleLooms = week.idleLooms;
      kanban = week.kanban;
    } else {
      const familyNeed = families.map((_, f) => sum(targetRemaining.filter((__, i) => data.products[i].f === f)));
      const monthlyOrder = (stage, kg, hours, label) => {
        if (kg > 0) orders.push({ day: 1, stage, kg, hours, label });
      };
      for (let f = 0; f < families.length; f++) {
        const knitted = cull(familyNeed[f] - next.fixed[f] - next.raw[f]);
        data.yarn[f].forEach((ratio, j) => consume(knitted * ratio, j));
        next.raw[f] += knitted;
        monthlyOrder(0, knitted, knitted * data.knit[f], families[f]);
      }
      for (let f = 0; f < families.length; f++) {
        const fixed = Math.min(next.raw[f], cull(familyNeed[f] - next.fixed[f]));
        next.raw[f] -= fixed;
        next.fixed[f] += fixed;
        monthlyOrder(1, fixed, fixed, 'Purga · ' + families[f]);
        monthlyOrder(2, fixed, fixed * data.process.fix[f] * 1.1, 'Fixação · ' + families[f]);
      }
      for (const [i, product] of data.products.entries()) {
        const kg = Math.min(next.fixed[product.f], targetRemaining[i]);
        if (kg <= 0) continue;
        consume(kg * .02, data.materials.findIndex(m => m.dye));
        next.fixed[product.f] -= kg;
        next.products[i] += kg;
        produced[i] += kg;
        monthlyOrder(1, kg, kg, 'Tingimento · ' + name(product));
        monthlyOrder(2, kg, kg * data.process.finish[i] * 1.1, 'Acabamento · ' + name(product));
      }
      const [wanted, qty] = sales(0);
      recordDay(0, wanted, qty);
    }
    if (lots) data.materials.forEach((m, i) => { if (m.dye) next.materials[i] += purchases[i]; });
    const revenue = sum(sold.map((value, i) => value * data.products[i].price));
    const penalty = sum(lost.map((kg, i) => kg * data.products[i].penalty + (lots && kg > 0 ? 5000 : 0)));
    const regular = sum(actualPurchases.map((value, i) => value * data.materials[i].cost));
    const rush = sum(emergency.map((value, i) => value * data.materials[i].cost * (lots ? 50 : 2)));
    const jetSize = (companies[game.company] ?? companies.media).jet;
    const assetPrices = [10000, { 30: 20000, 120: 50000, 480: 90000 }[jetSize], 120000];
    const machineRates = [5, (22400 / 6) / 140 * jetSize / 120 * { 30: .1, 120: .25, 480: .5 }[jetSize], 100];
    const fixed = lots ? 120000 + saturdayMachines.size * 1000 :
      sum(game.machines.map((value, i) => value * (machineRates[i] * decision.turns[i] * 140 + assetPrices[i] / 60)));
    const setup = lots ? sum(setupHours.map((hours, i) => hours * [30, 80, 150][i])) : 0;
    const inputs = lots ? sum(orders.map(row => row.kg * [.5, 3, 2][row.stage])) : 0;
    const orderFees = lots ? (actualPurchases.filter(value => value > 0).length +
      emergency.filter(value => value > 0).length) * 500 : 0;
    const extraProduction = (sum(advancedRaw) + sum(advancedFinished)) * 50;
    const productionFees = lots ? productionOrders * (pull ? 25 : 50) : 0;
    const outsourcing = lots ? -((idleLooms ?? loomWork.filter(hours => hours === 0).length) * 70 * 30 + idleJetHours * 120 + idleFrameHours * 300) :
      sum(decision.outsource.map((value, i) => value * [20, 2, 150][i]));
    const materialValue = sum(data.materials.map((m, i) => (materialOpening(game, i) + next.materials[i]) / 2 * m.cost));
    const productValue = lots ? sum(inventoryValueByDay) / inventoryValueByDay.length :
      sum(data.products.map((p, i) => (game.products[i] + next.products[i]) / 2 * p.cost));
    const averageStockValue = materialValue + productValue;
    const stockCost = averageStockValue * (lots ? .06 : .05);
    const capital = lots ? 0 : .03 * (averageStockValue + sum(game.machines.map((count, i) => count * assetPrices[i])));
    const equipment = lots ? 0 : sum(decision.investment.map((value, i) => (value >= 0 ? value : value * .1) * assetPrices[i]));
    const finance = { revenue, regular, rush, fixed, setup, inputs, orderFees, productionFees, extraProduction, outsourcing, stockCost, capital, equipment, penalty };
    const result = revenue - sum(Object.values(finance).slice(1));
    next.machines = next.machines.map((count, i) => Math.max(0, count + (lots ? 0 : decision.investment[i])));
    const forecasts = forecastRows(game, decision);
    next.schedule ??= {};
    horizon(game).slice(1).forEach((period, i) => {
      const width = data.products.length;
      const planned = decision.futurePlanned?.slice(i * width, (i + 1) * width);
      const purchases = decision.futurePurchases?.slice(i * 3, (i + 1) * 3);
      next.schedule[period] = { forecast: forecasts[i + 1],
        ...(game.mode === 1 && planned?.length ? { planned, purchases } : {}) };
    });
    if (sequence) {
      delete next.released;
      next.receipts = { period: game.period + 1, targets: produced.map((kg, i) => kg - advancedFinished[i]),
        knitting: rawProduced.map((kg, f) => kg - advancedRaw[f]) };
    }
    delete next.schedule[game.period];
    const { turns, market, priority, coverage, safety, lookahead, cards, fixedCards, rawCards, dyeSafety } = decision;
    next.settings = { turns, market, priority, coverage, safety, lookahead, cards, fixedCards, rawCards, dyeSafety };
    next.records.push({ period: game.period, demand, forecast: plan.predicted, sold, lost, produced, emergency,
      orders, daily, finance, result, ...(kanban ? { kanban } : {}), ...(sequence ? { agenda: sequence.agenda, receipts: plan.receipts, unassigned: sequence.unassigned, advancedRaw, advancedFinished } : {}), planned: plan.targets, closingStock: [...next.products], raw: [...next.raw], fixed: [...next.fixed] });
    next.period++;
    delete next.draft;
    return next;
  }
  return { families, colors, modes, model, name, create, baseline, horizon, forecastRows, defaults, orderPlan, capacity, purchasing, aps, autoAgenda, simulate, sum };
})();
