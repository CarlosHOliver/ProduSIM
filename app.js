(() => {
  const root = document.querySelector('#app');
  const nav = document.querySelector('#navigation');
  const notice = document.querySelector('#notice');
  const storageKey = 'lssp-web:v1';
  const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
  const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const fmt = n => number.format(n);
  const cash = n => currency.format(n);
  const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const tabs = { inicio: 'Módulos', plano: 'Planejamento', engenharia: 'Engenharia', resultados: 'Resultados' };
  const stage = ['Tecelagem', 'Purga e tinturaria', 'Fixação e acabamento'];
  const days = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  let saves = {};
  try { saves = JSON.parse(localStorage.getItem(storageKey) || '{}') || {}; }
  catch { notice.textContent = 'Não foi possível ler as simulações salvas neste navegador.'; }
  let active = 0;
  let chosenReport = null;
  const game = () => saves[active];
  const data = () => LSSP.model(game());
  const draft = () => ({ ...LSSP.defaults(game()), ...game().draft });
  function save(mode, next) {
    const all = mode === 'all' ? {} : { ...saves };
    if (next) all[mode] = next;
    else delete all[mode];
    localStorage.setItem(storageKey, JSON.stringify(all));
    saves = all;
  }
  const setNotice = text => { notice.textContent = text; };
  const table = (headers, rows) => '<div class="table-wrap"><table><thead><tr>' +
    headers.map(h => '<th scope="col">' + h + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map(row => '<tr><th scope="row">' + row[0] + '</th>' +
      row.slice(1).map(value => '<td>' + value + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  const card = (heading, inside, id) => '<section class="card"' + (id ? ' id="' + id + '"' : '') +
    '><h2' + (id ? ' tabindex="-1"' : '') + '>' + heading + '</h2>' + inside + '</section>';
  function field(key, value, label, { min = 0, max = 1000000, step = 1 } = {}) {
    return '<input type="number" name="' + key + '" aria-label="' + esc(label) + '" min="' + min + '" max="' + max +
      '" step="' + step + '" value="' + (value ?? '') + '"' + (value === null ? ' placeholder="Auto"' : '') + '>';
  }
  const fieldRow = (key, values, i, label, options) => field(key + '-' + i, values[i], label, options);
  const tag = text => '<span class="tag">' + text + '</span>';
  const descriptions = [
    'Planeje a produção mensal, as compras e a capacidade dos recursos de uma fábrica têxtil.',
    'Calcule as necessidades de materiais e programe ordens semanais com capacidade finita.',
    'Dimensione os supermercados e reponha estoques consumidos por meio de cartões Kanban.'
  ];
  function home() {
    const modules = LSSP.modes.map((name, i) => {
      const saved = saves[i + 1];
      const status = saved ? (saved.period > 24 ? 'Simulação concluída' : 'Período ' + saved.period + ' de 24') :
        (i === 0 ? '12 meses' : '12 semanas');
      const progress = saved ? '<div class="module-progress"><div style="width:' + (saved.records.length / 12 * 100) + '%"></div></div>' : '';
      return '<article class="card module module-' + (i + 1) + '"><div class="module-top">' +
        tag('PCP ' + (i + 1)) + '<span class="module-status">' + status + '</span></div>' +
        '<h3>' + name + '</h3><p class="muted">' + descriptions[i] + '</p>' +
        (saved ? '<p class="saved-group">' + esc(saved.group) + '</p>' + progress : '') +
        '<div class="actions module-actions"><button type="button" data-mode="' + (i + 1) + '">' +
        (saved ? 'Continuar simulação' : 'Iniciar simulação') + '</button>' +
        (saved ? '<button type="button" class="danger" data-reset="' + (i + 1) + '" aria-label="Resetar PCP ' + (i + 1) + '">Resetar</button>' : '') + '</div></article>';
    }).join('');
    return '<section class="hero"><div class="hero-copy"><h1>Simulador de<br>produção têxtil</h1>' +
      '<p>Planeje uma fábrica de malhas e acompanhe o efeito de cada decisão nos estoques, nas vendas e no resultado.</p></div>' +
      '<div class="hero-photo" aria-hidden="true"></div></section>' +
      '<section class="modules" aria-labelledby="modules-title"><div class="section-title"><h2 id="modules-title" tabindex="-1">Módulos de simulação</h2>' +
      '<p>Seu progresso é salvo neste navegador.</p></div><div class="grid">' + modules + '</div>' +
      (Object.keys(saves).length > 1 ? '<div class="reset-all"><button type="button" class="danger" data-reset="all">Resetar todos os módulos</button></div>' : '') + '</section>' +
      '<dialog id="new-game" aria-labelledby="new-game-title"><form id="start"><h2 id="new-game-title">Novo grupo</h2>' +
      '<label>Nome do grupo<input name="group" maxlength="80" required autocomplete="off" autofocus></label>' +
      '<label id="company-choice" hidden>Estrutura fabril<select name="company"><option value="pequena">Pequena</option>' +
      '<option value="media" selected>Média</option><option value="grande">Grande</option></select></label>' +
      '<div class="actions dialog-actions"><button type="button" class="secondary" data-action="cancel">Cancelar</button><button>Começar</button></div></form></dialog>';
  }
  function heading(title, sub) {
    const g = game();
    const completed = g.records.length;
    const segments = Array.from({ length: 12 }, (_, i) => '<span' + (i < completed ? ' class="done"' : '') + '></span>').join('');
    return '<div class="page-heading"><div>' + tag('PCP ' + g.mode + ' · ' + esc(g.group)) +
      '<h1>' + title + '</h1><p class="muted">' + sub + '</p></div><div class="period-status">' +
      '<span>Períodos concluídos</span><strong>' + completed + ' <small>/ 12</small></strong>' +
      '<div class="progress" role="progressbar" aria-label="Períodos simulados" aria-valuemin="0" aria-valuemax="12" aria-valuenow="' +
      completed + '">' + segments + '</div></div></div>';
  }
  function chart(history) {
    const series = ['#2858d9', '#008574', '#ad5b18'];
    const max = Math.max(1, ...history.flat());
    const x = i => 52 + 518 * i / Math.max(1, history.length - 1);
    const y = value => 185 - 155 * value / max;
    let lines = '';
    for (let i = 0; i <= 4; i++) {
      const height = y(max / 4 * i);
      lines += '<line x1="52" x2="570" y1="' + height + '" y2="' + height + '" stroke="#dae2ee"/>' +
        '<text x="44" y="' + (height + 4) + '" text-anchor="end">' + fmt(Math.round(max / 4 * i)) + '</text>';
    }
    for (let f = 0; f < 3; f++) {
      const points = history.map((row, i) => x(i) + ',' + y(row[f])).join(' ');
      lines += '<polyline points="' + points + '" fill="none" stroke-width="2.6" stroke-linejoin="round" stroke="' + series[f] + '"/>';
    }
    return '<svg class="chart" role="img" aria-label="Evolução da demanda por família" viewBox="0 0 600 200">' + lines +
      '</svg><div class="legend">' + LSSP.families.map((f, i) => '<span style="--line:' + series[i] + '">' + f + '</span>').join('') + '</div>';
  }
  function planRows(d, plan) {
    const g = game();
    return data().products.map((p, i) => {
      const name = LSSP.name(p);
      const visible = [name, fmt(plan.predicted[i]), fmt(g.products[i])];
      if (g.mode === 3) return [...visible, fmt(plan.calculated[i]), fieldRow('cards', d.cards, i, 'Cartões propostos para ' + name), fmt(plan.goals[i])];
      if (g.mode === 2) return [name, fmt(plan.predicted[i]), fmt(g.products[i] - plan.receipts.targets[i]),
        fmt(plan.receipts.targets[i]), fmt(plan.projectedStock[i]), fmt(plan.targets[i])];
      return [...visible, fieldRow('planned', d.planned, i, 'Produção planejada de ' + name, { step: 1 }), fmt(plan.targets[i])];
    });
  }
  function capacityMarkup(d, plan, cap) {
    const g = game();
    const monthly = g.mode === 1;
    const headers = ['Setor', 'Carga estimada', 'Disponível'];
    if (monthly) headers.push('Máquinas', 'Turnos', 'Terceirização', 'Alteração futura');
    const rows = stage.map((label, i) => {
      const unit = monthly && i === 1 ? ' kg' : ' h';
      const warn = cap.load[i] > cap.available[i];
      const row = [label, '<span class="' + (warn ? 'bad' : 'good') + '">' + fmt(cap.load[i]) + unit + '</span>', fmt(cap.available[i]) + unit];
      if (!monthly) return row;
      return [...row, g.machines[i],
        fieldRow('turns', d.turns, i, 'Turnos de ' + label, { max: 3 }),
        fieldRow('outsource', d.outsource, i, 'Capacidade terceirizada de ' + label),
        fieldRow('investment', d.investment, i, 'Máquinas para comprar ou vender em ' + label, { min: -g.machines[i], max: 50 })];
    });
    const settings = monthly ? '<label>Cenário de mercado<select name="market">' +
      [[1,'Massa · 1 cor'],[3,'Lotes · 3 cores'],[10,'Encomenda · 10 cores']].map(([v, label]) => '<option value="' + v + '"' + (d.market === v ? ' selected' : '') + '>' + label + '</option>').join('') +
      '</select></label><p class="muted">A compra ou venda de máquinas altera a capacidade disponível no período seguinte.</p>' :
      '<div class="row"><label class="check"><input type="checkbox" name="saturday"' + (d.saturday ? ' checked' : '') + '> Produzir no sábado</label>' +
      (g.mode === 2 ? '<label>Prioridade da sequência<select name="priority">' +
        [['classic','Sequência padrão do LSSP'],['due','Maior urgência de estoque'],['short','Menor ordem'],['setup','Agrupar por cor']].map(([v, label]) => '<option value="' + v + '"' + (d.priority === v ? ' selected' : '') + '>' + label + '</option>').join('') + '</select></label>' : '') + '</div>';
    return card('Capacidade', settings + table(headers, rows), 'capacidade');
  }
  const apsNames = { OM: 'Malharia', OF: 'Fixação', OA: 'Acabamento' };
  function clock(minutes, seconds = false) {
    const total = Math.round(minutes * 60);
    const hhmm = [Math.floor(total / 3600), Math.floor(total / 60) % 60]
      .map(value => String(value).padStart(2, '0')).join(':');
    return seconds ? hhmm + ':' + String(total % 60).padStart(2, '0') : hhmm;
  }
  function operationTime(start, end, day, endDay) {
    return days[day] + ' ' + clock(start) + '–' + (endDay === day ? '' : days[endDay] + ' ') + clock(end);
  }
  function agendaMarkup(g, d, plan) {
    const sequence = LSSP.aps(g, d, plan);
    const rows = sequence.agenda.map((r, i) => {
      const operations = sequence.operations.filter(op => op.i === i);
      const interval = op => {
        if (!op) return '—';
        const endDay = Math.floor(op.end / 1440);
        return operationTime(op.start, op.end - endDay * 1440, op.day, endDay);
      };
      const product = r.kind === 'OA' ? LSSP.name(data().products[r.item]) : LSSP.families[r.item];
      return [i + 1, r.kind + ' · ' + product, fmt(r.kg),
        (r.kind === 'OM' ? 'Tear ' : 'Jet ') + (r.machine + 1) + ' · ' + interval(operations.find(op => op.stage !== 2)),
        interval(operations.find(op => op.stage === 2)),
        '<div class="actions"><button type="button" class="secondary" data-aps-edit="' + i + '" aria-label="Editar ordem ' + (i + 1) +
          '">Editar</button><button type="button" class="secondary" data-aps-delete="' + i + '" aria-label="Remover ordem ' + (i + 1) + '">Remover</button></div>'];
    });
    const missing = Object.entries(sequence.unassigned).map(([kind, amounts]) => apsNames[kind] + ': ' + fmt(LSSP.sum(amounts)) + ' kg').join(' · ');
    const issues = sequence.errors.length ? '<div class="aps-issues" role="alert"><strong>Corrija a agenda antes de simular</strong><ul>' +
      sequence.errors.map(error => '<li>' + esc(error) + '</li>').join('') + '</ul></div>' : '';
    const shortfall = plan.projectedStock.map((kg, i) => [LSSP.name(data().products[i]), Math.max(0, -kg)])
      .filter(row => row[1] > 0);
    return card('Agenda APS', '<p>Uma ordem de malharia pode continuar no próximo turno. Os lotes de malha crua entram no estoque conforme são concluídos. No beneficiamento, o estoque é consumido no jet e recebido ao terminar na rama. Se faltar malha crua, o PCP2 pode antecipar lotes já programados na semana.</p>' +
      '<div class="actions aps-actions"><button type="button" class="secondary" data-action="auto-aps">Gerar agenda automática</button>' +
      '<button type="button" data-aps-edit="new">Adicionar ordem</button></div>' + issues +
      '<p><strong>Em aberto</strong> · ' + missing + '</p>' +
      (shortfall.length ? '<details><summary>Necessidades sem cobertura no período congelado</summary>' +
        table(['Malha', 'Déficit projetado (kg)'], shortfall.map(([name, kg]) => [name, fmt(kg)])) + '</details>' : '') +
      (rows.length ? table(['Ordem', 'Malha', 'Quantidade (kg)', 'Tear ou jet', 'Rama', 'Ações'], rows) :
        '<p>Nenhuma ordem está programada para esta semana.</p>'), 'agenda-aps');
  }
  function editOrder(index) {
    const g = game();
    const decision = read(document.querySelector('#decision'));
    const agenda = decision.agenda ?? [];
    const isNew = index === 'new';
    const row = isNew ? { kind: 'OM', item: 0, kg: 30, machine: 0, day: 0, start: 300, frameDay: 0, frameStart: 300 } : agenda[index];
    const options = (values, selected) => values.map(([value, label]) =>
      '<option value="' + value + '"' + (value === selected ? ' selected' : '') + '>' + esc(label) + '</option>').join('');
    const dayOptions = value => options(days.slice(0, decision.saturday ? 6 : 5).map((day, i) => [i, day]), value);
    root.insertAdjacentHTML('beforeend', '<dialog aria-labelledby="aps-dialog-title"><form id="aps-editor">' +
      '<h2 id="aps-dialog-title">' + (isNew ? 'Adicionar ordem' : 'Editar ordem ' + (Number(index) + 1)) + '</h2>' +
      '<div class="aps-fields"><label>Tipo de ordem<select name="kind">' + options(Object.entries(apsNames), row.kind) +
      '</select></label><label>Malha<select name="item"></select></label><label>Quantidade (kg)<input name="kg" type="number" required value="' + row.kg +
      '"></label><label>Máquina<select name="machine"></select></label><label>Dia no tear ou jet<select name="day">' + dayOptions(row.day) +
      '</select></label><label>Início no tear ou jet<input type="time" name="start" step="1" required value="' + clock(row.start, true) +
      '"></label><label data-frame>Dia na rama<select name="frameDay">' + dayOptions(row.frameDay) +
      '</select></label><label data-frame>Início na rama<input type="time" name="frameStart" step="1" required value="' + clock(row.frameStart, true) +
      '"></label></div><div class="actions dialog-actions"><button type="button" class="secondary" data-action="cancel-order">Cancelar</button>' +
      '<button type="submit">Salvar ordem</button></div></form></dialog>');
    const dialog = root.lastElementChild;
    const form = dialog.querySelector('form');
    function configure(kind, item, machine) {
      const om = kind === 'OM';
      const items = kind === 'OA' ? data().products.map(LSSP.name) : LSSP.families;
      form.elements.item.innerHTML = options(items.map((value, i) => [i, value]), item);
      form.elements.machine.innerHTML = options(Array.from({ length: om ? 5 : 3 }, (_, i) =>
        [i, (om ? 'Tear ' : 'Jet ') + (i + 1)]), machine);
      form.elements.kg.min = form.elements.kg.step = om ? 30 : 120;
      form.elements.kg.max = om ? 930 : 120;
      for (const label of form.querySelectorAll('[data-frame]')) label.hidden = om;
    }
    configure(row.kind, row.item, row.machine);
    form.elements.kind.addEventListener('change', () => {
      configure(form.elements.kind.value, 0, 0);
      form.elements.kg.value = form.elements.kg.min;
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const fields = new FormData(form);
      const time = key => { const [h, m, s = 0] = fields.get(key).split(':').map(Number); return h * 60 + m + s / 60; };
      const order = { kind: fields.get('kind'), item: Number(fields.get('item')), kg: Number(fields.get('kg')),
        machine: Number(fields.get('machine')), day: Number(fields.get('day')), start: time('start'),
        frameDay: Number(fields.get('frameDay')), frameStart: time('frameStart') };
      try {
        decision.agenda = [...agenda];
        if (isNew) decision.agenda.push(order);
        else decision.agenda[Number(index)] = order;
        save(active, { ...g, draft: decision });
        dialog.close();
        showAgenda('Ordem salva. Confira a validação da agenda.');
      } catch (error) { setNotice(error.message); }
    });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    dialog.showModal();
  }
  function showAgenda(message) {
    setNotice(message);
    render();
    const section = document.querySelector('#agenda-aps');
    section.querySelector('h2').focus({ preventScroll: true });
    section.scrollIntoView({ block: 'start' });
  }
  function planning() {
    const g = game();
    const d = draft();
    const plan = LSSP.orderPlan(g, d);
    const cap = LSSP.capacity(g, d, plan);
    const purchases = LSSP.purchasing(g, d, plan);
    const past = data().history.concat(g.records.map(rec => LSSP.families.map((_, f) =>
      LSSP.sum(rec.demand.filter((__, i) => data().products[i].f === f)))));
    const forecast = table(['Família', 'Última demanda (kg)', 'Previsão (kg)'], LSSP.families.map((name, i) =>
      [name, fmt(past.at(-1)[i]), fieldRow('forecast', d.forecast, i, 'Previsão de ' + name)]));
    const history = '<details><summary>Tabela de demanda histórica</summary>' + table(['Período', ...LSSP.families],
      past.map((values, i) => [i + 1, ...values.map(fmt)])) + '</details>';
    const periods = LSSP.horizon(g);
    const future = periods.slice(1);
    const futureForecast = future.length ? '<details><summary>Previsões dos próximos períodos</summary>' +
      table(['Período', ...LSSP.families], future.map((period, i) => [period, ...LSSP.families.map((name, f) =>
        fieldRow('futureForecast', d.futureForecast, i * 3 + f, 'Previsão de ' + name + ' no período ' + period))])) + '</details>' : '';
    const forecastErrors = LSSP.families.map((name, f) => {
      const indices = data().products.flatMap((p, i) => p.f === f ? [i] : []);
      const historical = data().history.map((row, i) => row[f] - data().historicalForecast[i][f]);
      const errors = g.records.map(r => LSSP.sum(indices.map(i => r.demand[i] - r.forecast[i])));
      const prior = historical.concat(errors.slice(0, -1));
      const mad = LSSP.sum(prior.map(Math.abs)) / prior.length;
      const last = errors.at(-1);
      return [name, last === undefined ? '—' : fmt(last), errors.length ? fmt(LSSP.sum(errors)) : '—', fmt(mad),
        fmt(4 * mad) + (Math.abs(last) > 4 * mad ? ' · fora do limite' : '')];
    });
    const accuracy = '<details><summary>Erros de previsão dos períodos simulados</summary>' +
      table(['Família', 'Último erro (kg)', 'Erro acumulado (kg)', 'MAD (kg)', 'Limite ±4 MAD (kg)'], forecastErrors) + '</details>';
    const kanban = g.mode === 3 ? '<div class="row"><label>Dias de cobertura' + field('coverage', d.coverage, 'Dias de cobertura', {min: 1, max: 30}) +
      '</label><label>Segurança (%)' + field('safety', d.safety, 'Segurança do Kanban', {max: 300}) +
      '</label><label>Semanas para dimensionar<select name="lookahead">' + [1, 2, 4].map(weeks =>
        '<option value="' + weeks + '"' + (weeks === d.lookahead ? ' selected' : '') + '>' + weeks + '</option>').join('') +
      '</select></label></div><p class="muted">O cálculo usa a demanda projetada no horizonte selecionado. Deixe a proposta vazia para usar o valor calculado.</p>' : '';
    const intermediates = g.mode === 3 ? '<h3>Malhas fixadas e cruas</h3>' +
      table(['Supermercado', 'Lote (kg)', 'Estoque (kg)', 'Cartões calculados', 'Proposta de cartões', 'Meta (kg)'],
        [['SMP · Fixada', 120, 'fixedCards', g.fixed, plan.fixedCalculated, plan.fixedGoal],
         ['SMC · Crua', 30, 'rawCards', g.raw, plan.rawCalculated, plan.rawGoal]].flatMap(([label, lot, key, stock, counts, goals]) =>
          LSSP.families.map((name, f) => [label + ' · ' + name, lot, fmt(stock[f]), fmt(counts[f]),
            fieldRow(key, d[key], f, 'Cartões propostos para ' + label + ' ' + name), fmt(goals[f])]))) : '';
    const roughCapacity = table(['Período', ...stage], plan.periods.map((row, i) => {
      const projectedGame = g.mode === 1 && i > 0 ?
        { ...g, machines: g.machines.map((count, j) => Math.max(0, count + d.investment[j])) } : g;
      const limits = LSSP.capacity(projectedGame, { ...d, saturday: false }, row);
      return [periods[i], ...limits.load.map((load, j) => '<span class="' +
        (load > limits.available[j] ? 'bad' : 'good') + '">' + fmt(load) + ' / ' + fmt(limits.available[j]) +
        (g.mode === 1 && j === 1 ? ' kg' : ' h') + '</span>')];
    }));
    const monthlyDecisions = g.mode === 1 && future.length ? '<h3>Produção e compras dos próximos meses</h3>' +
      '<p class="muted">Deixe a produção vazia para usar a necessidade projetada. Os valores serão aplicados no mês correspondente.</p>' +
      table(['Mês', ...LSSP.families.map(n => 'Produzir ' + n + ' (kg)'), ...data().materials.map(m => 'Comprar ' + esc(m.name) + ' (kg)')],
        future.map((period, i) => [period, ...LSSP.families.map((n, f) => fieldRow('futurePlanned', d.futurePlanned, i * 3 + f, 'Produção de ' + n + ' no mês ' + period)),
          ...data().materials.map((m, j) => fieldRow('futurePurchases', d.futurePurchases, i * 3 + j, 'Compra de ' + m.name + ' no mês ' + period))])) : '';
    const staged = g.mode === 2 ? '<h3>Necessidades de fabricação no período</h3>' +
      table(['Família', 'Crua recebida (kg)', 'Liberação crua (kg)', 'Liberação fixada (kg)'], LSSP.families.map((family, i) =>
        [family, fmt(plan.receipts.knitting[i]), fmt(plan.knitting[i]), fmt(plan.fixing[i])])) : '';
    const projected = card('Planejamento do horizonte', '<h3>Carga estimada / capacidade em turno normal</h3>' +
      roughCapacity + staged + monthlyDecisions +
      (g.mode === 2 && g.period < 24 ? '<h3>Plano mestre de acabamento da semana ' + (g.period + 1) + '</h3>' +
        '<p>O plano mestre da próxima semana alimenta as liberações de acabamento desta semana. Deixe o campo vazio para cálculo automático.</p>' +
        table(['Malha', 'Previsão (kg)', 'Recebimento planejado (kg)', 'Calculado (kg)'], data().products.map((product, i) => {
          const name = LSSP.name(product);
          return [name, fmt(plan.periods[1].predicted[i]), fieldRow('planned', d.planned, i,
            'Produção de ' + name + ' na semana ' + (g.period + 1), { step: 120 }), fmt(plan.periods[1].incoming[i])];
        })) : '') + (g.mode === 2 ? '<details><summary>MRP de acabamento por semana</summary>' +
        table(['Semana e malha', 'Previsão (kg)', 'Recebimento (kg)', 'Saldo projetado (kg)', 'Liberação (kg)'],
          plan.periods.flatMap((row, k) => data().products.map((p, i) => [periods[k] + ' · ' + LSSP.name(p),
            fmt(row.predicted[i]), fmt(row.incoming[i]), fmt(row.projectedStock[i]), fmt(row.targets[i])]))) + '</details>' : ''), 'horizonte');
    const canProject = g.mode === 1 && cap.load.every((load, i) => load <= cap.available[i] + .001);
    const preview = canProject ? LSSP.simulate(g, d, { projection: true }).records.at(-1) : null;
    const planPreview = g.mode === 2 ? agendaMarkup(g, d, plan) : !preview ? '' : card('Projeção financeira do mês',
      '<p class="muted">Estimativa a partir da previsão e do plano, antes das variações da simulação.</p>' +
      table(['Indicador', 'Valor'], [['Receita prevista', cash(preview.finance.revenue)],
        ['Compras normais e de emergência', cash(preview.finance.regular + preview.finance.rush)],
        ['Multa por perdas estimadas', cash(preview.finance.penalty)], ['Resultado projetado', cash(preview.result)]]));
    const productionHeaders = ['Malha', 'Demanda prevista (kg)', 'Estoque inicial (kg)', ...(g.mode === 3
      ? ['Cartões', 'Proposta de cartões', 'Supermercado (kg)'] : ['Plano (kg)', 'Ordem (kg)'])];
    if (g.mode === 2) productionHeaders.splice(2, 3, 'Estoque sem recebimento (kg)', 'Recebimento congelado (kg)',
      'Saldo projetado (kg)', 'Liberação MRP (kg)');
    const supply = table(['Material', 'Estoque (kg)', 'Chega agora (kg)', 'Consumo previsto (kg)', 'Saldo sem reposição (kg)', 'Ponto de pedido (kg)', 'Compra sugerida (kg)', 'Ordem (kg)'],
      data().materials.map((m, i) => [esc(m.name), fmt(g.mode === 2 ? Math.round(g.materials[i]) : g.materials[i]), fmt(g.arrivals[i][0]), fmt(plan.needs[i]), fmt(purchases[i].expected),
        g.mode === 1 ? '—' : fmt(purchases[i].point), fmt(purchases[i].suggested), g.mode !== 1 && !m.dye
          ? fmt(purchases[i].order) + ' · MRP' : fieldRow('purchases', d.purchases, i, 'Compra de ' + m.name,
            { step: g.mode !== 1 && m.dye ? 10 : 1 })]));
    const sections = [['demanda', 'Demanda e previsão'], ['producao', g.mode === 3 ? 'Kanban' : 'Produção'],
      ['capacidade', 'Capacidade'], ['compras', 'Compras']];
    sections.splice(2, 0, ['horizonte', 'Plano futuro']);
    if (g.mode === 2) sections.splice(4, 0, ['agenda-aps', 'Agenda APS']);
    const shortcuts = '<div class="section-links" role="group" aria-label="Seções do plano">' + sections.map(([id, label]) =>
      '<button type="button" class="secondary" data-section="' + id + '">' + label + '</button>').join('') + '</div>';
    return heading((g.mode === 1 ? 'Mês ' : 'Semana ') + g.period, LSSP.modes[g.mode - 1] + ' · Período ' + g.period + ' de 24') +
      shortcuts + '<form id="decision">' + card('Demanda e previsão', '<div class="forecast-layout"><div class="chart-panel">' + chart(past) + history + accuracy + '</div>' + forecast + '</div>' + futureForecast, 'demanda') + card(g.mode === 3 ? 'Supermercado Kanban' : 'Plano de produção',
        (g.mode === 2 ? '<p>Previsões alteram o saldo projetado e as liberações. Os recebimentos já programados permanecem congelados.</p>' : '') +
        kanban + table(productionHeaders, planRows(d, plan)) + intermediates, 'producao') + projected + capacityMarkup(d, plan, cap) + planPreview +
      card('Compras e necessidades de materiais', (g.mode === 1 ? '' : '<label>Estoque de segurança dos corantes (kg)' +
        field('dyeSafety', d.dyeSafety, 'Estoque de segurança de corantes') + '</label>') + supply +
        '<p class="actions"><button type="button" class="secondary" data-action="suggest">Usar compras sugeridas</button></p>', 'compras') +
      '<div class="toolbar"><span>Período ' + g.period + ' de 24</span><div class="actions"><button type="button" class="secondary" data-action="review">Recalcular plano</button><button type="submit">Simular período</button></div></div></form>';
  }
  function engineering() {
    const g = game();
    const d = data();
    return heading('Engenharia do produto', 'Cadastro e parâmetros recuperados do cenário original.') +
      card('Fluxo produtivo', '<p>Fios → malharia → supermercado de malha crua (SMC) → purga e fixação → supermercado de malha prefixada (SMP) → tingimento e acabamento → supermercado de malha acabada (SMA).</p>') +
      card('Estrutura e taxa de tecelagem', table(['Família', ...d.materials.filter(m => !m.dye).map(m => esc(m.name)), 'Horas de tear por kg'],
        LSSP.families.map((f, i) => [f, ...d.materials.map((m, j) => m.dye ? null : fmt(d.yarn[i][j])).filter(v => v !== null), fmt(d.knit[i])]))) +
      card('Produtos acabados', table(['Malha', 'Preço por kg', 'Multa por kg perdido', 'Estoque inicial (kg)'],
        d.products.map(p => [LSSP.name(p), cash(p.price), cash(p.penalty), fmt(p.stock)]))) +
      card('Matérias-primas', table(['Item', 'Custo por kg', 'Prazo em períodos', 'Estoque inicial (kg)'],
        d.materials.map(m => [esc(m.name), cash(m.cost), fmt(m.lead), fmt(m.stock)]))) +
      '<button class="danger" type="button" data-reset="' + g.mode + '">Resetar este módulo</button>';
  }
  const financeLabels = { revenue: 'Receita de vendas', regular: 'Compras planejadas', rush: 'Compras de emergência',
    fixed: 'Custos fixos e horas extras', setup: 'Setups', inputs: 'Insumos de produção', orderFees: 'Emissão de pedidos de compra', productionFees: 'Emissão de ordens de produção', extraProduction: 'Produção extra por antecipação',
    outsourcing: 'Terceirização (custo ou receita)', stockCost: 'Manutenção de estoque', capital: 'Custo de capital', equipment: 'Compra ou venda de equipamentos',
    penalty: 'Multa por vendas perdidas' };
  function kanbanHistory(record) {
    if (!record.kanban) return '';
    const stages = [['OA', 'SMA · Malhas acabadas'], ['OF', 'SMP · Malhas fixadas'], ['OM', 'SMC · Malhas cruas']];
    const sections = stages.map(([kind, title]) => '<details><summary>' + title + '</summary>' +
      table(['Malha e dia', 'Propostos', 'No supermercado', 'No quadro', 'Emitidos', 'Em produção ao fechar', 'Concluídos', 'Estoque (kg)'],
        record.kanban.filter(row => row.kind === kind).map(row => {
          const name = kind === 'OA' ? LSSP.name(data().products[row.item]) : LSSP.families[row.item];
          return [name + ' · ' + (row.day ? days[row.day - 1] : 'Inicial'), fmt(row.target), fmt(row.supermarket),
            fmt(row.board), fmt(row.issued), fmt(row.inProduction), fmt(row.completed), fmt(row.stock)];
        })) + '</details>').join('');
    return card('Histórico diário do Kanban',
      '<p class="muted">A malha retorna ao supermercado na conclusão. Um cartão emitido pode continuar em produção no fechamento do dia.</p>' + sections);
  }
  function results() {
    const g = game();
    const records = g.records;
    if (!records.length) return heading('Resultados', 'Acompanhamento físico e financeiro.') +
      card('Nenhum período simulado', '<p>O resultado será disponibilizado após a primeira simulação.</p><a href="#plano">Voltar ao planejamento</a>');
    const record = records.find(r => r.period === chosenReport) ?? records.at(-1);
    const sold = LSSP.sum(record.sold);
    const wanted = record.lost ? sold + LSSP.sum(record.lost) : LSSP.sum(record.demand);
    const accumulated = LSSP.sum(records.map(r => r.result));
    const row = (name, value) => '<article class="card kpi">' + name + '<strong>' + value + '</strong></article>';
    const detail = table(['Malha','Demanda prevista (kg)','Demanda real (kg)','Produção planejada (kg)','Produzido (kg)','Vendido (kg)','Perdido (kg)','Estoque final (kg)'],
      data().products.map((p, i) => [LSSP.name(p), fmt(record.forecast[i]), fmt(record.demand[i]), record.planned ? fmt(record.planned[i]) : '—', fmt(record.produced[i]),
        fmt(record.sold[i]), fmt(record.lost?.[i] ?? record.demand[i] - record.sold[i]), fmt(record.closingStock[i])]));
    const complete = g.period > 24;
    const printAction = complete ? '<a class="button-link" href="#relatorio">Relatório final em PDF</a>' :
      '<button type="button" class="secondary" data-action="print">Imprimir período</button>';
    const advances = record.advancedRaw ? [
      ...record.advancedRaw.map((kg, i) => ['Crua', LSSP.families[i], kg]),
      ...record.advancedFinished.map((kg, i) => ['Acabada', LSSP.name(data().products[i]), kg])
    ].filter(row => row[2] > 0) : [];
    const pending = record.unassigned ? [['OM', 'Malharia'], ['OF', 'Fixação'], ['OA', 'Acabamento']].map(([kind, name]) =>
      [name, fmt(LSSP.sum(record.unassigned[kind]))]) : [];
    const picker = '<div class="actions spread"><label>Período<select id="report">' + records.map(r =>
      '<option value="' + r.period + '"' + (record === r ? ' selected' : '') + '>' + r.period + '</option>').join('') + '</select></label>' +
      '<div class="actions"><button type="button" class="secondary" data-action="csv">Exportar CSV</button>' + printAction + '</div></div>';
    return heading(g.period > 24 ? 'Simulação concluída' : 'Resultados', LSSP.modes[g.mode - 1] + ' · ' + records.length + ' períodos simulados') +
      picker + '<div class="grid results-grid">' + row('Resultado do período', cash(record.result)) + row('Resultado acumulado', cash(accumulated)) +
      row('Atendimento da demanda', wanted ? fmt(sold / wanted * 100) + '%' : '—') + '</div>' +
      card('Produção e vendas', detail) +
      card('Demonstração financeira', table(['Conta','Valor'], [...Object.entries(record.finance).map(([k, v]) => [financeLabels[k], cash(v)]), ['Resultado', cash(record.result)]])) +
      kanbanHistory(record) +
      card('Compras de emergência', table(['Material','Quantidade (kg)'], data().materials.map((m, i) => [esc(m.name), fmt(record.emergency[i])]))) +
      (g.mode === 1 ? '' : card('Vendas por dia', table(['Dia','Demanda (kg)','Vendido (kg)','Perdido (kg)','Estoque final (kg)'],
        record.daily.map(r => [days[r.day - 1], fmt(r.wanted), fmt(r.sold), fmt(r.lost), fmt(r.stock)])))) +
      (advances.length ? card('Produção antecipada',
        '<p>Os volumes usados nesta semana são abatidos dos recebimentos seguintes. O acabamento de sábado não atende às vendas dos dias úteis.</p>' +
        table(['Malha', 'Antecipado (kg)', 'Custo'], advances.map(([stage, name, kg]) =>
          [stage + ' · ' + name, fmt(kg), cash(kg * 50)]))) : '') +
      (record.receipts ? card('Recebimentos congelados de acabamento', table(['Malha', 'Quantidade (kg)'],
        data().products.map((p, i) => [LSSP.name(p), fmt(record.receipts.targets[i])]))) : '') +
      (pending.length ? card('Ordens em aberto no fechamento', table(['Etapa', 'Quantidade (kg)'], pending)) : '') +
      card('Ordens executadas', record.orders.length ? '<details><summary>Ver ' + record.orders.length + ' operações</summary>' +
        table(['Operação', ...(g.mode === 3 ? ['Emissão', 'Dia na máquina'] : ['Dia']), 'Horário', 'Quantidade (kg)', 'Carga'],
          record.orders.map(r => [esc(r.label), ...(g.mode === 3 ? [days[r.issuedDay - 1] ?? '—'] : []), g.mode === 1 ? '—' : days[r.day - 1],
          r.start === undefined ? '—' : operationTime(r.start, r.end, r.day - 1, (r.endDay ?? r.day) - 1),
          fmt(r.kg), fmt(r.hours) + (g.mode === 1 && r.stage === 1 ? ' kg' : ' h')])) + '</details>' : '<p>Nenhuma ordem executada.</p>') +
      card('Histórico', table(['Período','Receita','Vendido (kg)','Resultado'], records.map(r =>
        [r.period, cash(r.finance.revenue), fmt(LSSP.sum(r.sold)), cash(r.result)]))) +
      (g.period <= 24 ? '<p><a href="#plano">Planejar o próximo período</a></p>' : '');
  }
  function finalReport() {
    const g = game();
    const records = g.records;
    const total = key => LSSP.sum(records.map(r => LSSP.sum(r[key])));
    const money = key => LSSP.sum(records.map(r => r.finance[key] ?? 0));
    const sold = total('sold');
    const lost = LSSP.sum(records.map(r => r.lost ? LSSP.sum(r.lost) : LSSP.sum(r.demand) - LSSP.sum(r.sold)));
    const result = LSSP.sum(records.map(r => r.result));
    const percent = (amount, base) => base ? fmt(amount / base * 100) + '%' : '—';
    const indicator = (label, value) => '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>';
    const closing = records.at(-1);
    const productRows = data().products.map((p, i) => {
      const demand = LSSP.sum(records.map(r => r.demand[i]));
      const sales = LSSP.sum(records.map(r => r.sold[i]));
      return [LSSP.name(p), fmt(LSSP.sum(records.map(r => r.produced[i]))), fmt(demand), fmt(sales),
        fmt(LSSP.sum(records.map(r => r.lost?.[i] ?? r.demand[i] - r.sold[i]))), fmt(closing.closingStock[i])];
    });
    const periodRows = records.map(r => {
      const demand = LSSP.sum(r.demand);
      const sales = LSSP.sum(r.sold);
      return [r.period, fmt(LSSP.sum(r.produced)), fmt(demand), fmt(sales), percent(sales, r.lost ? sales + LSSP.sum(r.lost) : demand),
        cash(r.finance.revenue), cash(r.result)];
    });
    const financeRows = Object.entries(financeLabels).map(([key, label]) => [label, cash(money(key))]);
    financeRows.push(['Resultado acumulado', cash(result)]);
    const subtitle = 'PCP ' + g.mode + ' · ' + LSSP.modes[g.mode - 1];
    return '<div class="report-tools actions spread"><a href="#resultados">Voltar aos resultados</a>' +
      '<button type="button" data-action="print">Imprimir / salvar em PDF</button></div>' +
      '<article class="final-report" aria-labelledby="report-title">' +
      '<section class="report-sheet"><div class="report-banner"><p>LSSP Web · ' + subtitle + '</p>' +
      '<h1 id="report-title">Relatório final da simulação</h1><dl class="report-meta"><div><dt>Grupo</dt><dd>' +
      esc(g.group) + '</dd></div><div><dt>Horizonte</dt><dd>' + (g.mode === 1 ? 'Meses' : 'Semanas') +
      ' ' + records[0].period + ' a ' + closing.period + '</dd></div></dl></div>' +
      '<h2>Resumo consolidado</h2><dl class="report-kpis">' + indicator('Resultado acumulado', cash(result)) +
      indicator('Receita total', cash(money('revenue'))) + indicator('Atendimento da demanda', percent(sold, sold + lost)) +
      indicator('Produção total', fmt(total('produced')) + ' kg') + indicator('Vendas totais', fmt(sold) + ' kg') +
      indicator('Vendas perdidas', fmt(lost) + ' kg') + '</dl>' +
      '<h2>Evolução por período</h2>' +
      table(['Período', 'Produção (kg)', 'Demanda (kg)', 'Vendas (kg)', 'Atendimento', 'Receita', 'Resultado'], periodRows) +
      '</section><section class="report-sheet"><div class="report-continuation">LSSP Web · ' + subtitle +
      ' <span>' + esc(g.group) + '</span></div><h2>Produção e vendas por malha</h2>' +
      table(['Malha', 'Produção (kg)', 'Demanda (kg)', 'Vendas (kg)', 'Perdas (kg)', 'Estoque final (kg)'], productRows) +
      '<h2>Demonstrativo financeiro acumulado</h2><div class="report-finance">' +
      table(['Conta', 'Valor'], financeRows) + '</div></section></article>';
  }
  function resetDialog(scope) {
    const all = scope === 'all';
    const title = all ? 'Resetar todos os módulos?' : 'Resetar PCP ' + scope + '?';
    const message = all ? 'Todos os grupos, planos e resultados dos simuladores serão removidos deste navegador.' :
      'Os planos e resultados de ' + esc(saves[scope].group) + ' serão removidos deste navegador.';
    root.insertAdjacentHTML('beforeend', '<dialog aria-labelledby="reset-title" aria-describedby="reset-message">' +
      '<form id="reset-data" data-scope="' + scope + '" method="dialog"><h2 id="reset-title">' + title + '</h2>' +
      '<p id="reset-message">' + message + '</p><div class="actions dialog-actions">' +
      '<button class="secondary" value="cancel" autofocus>Cancelar</button>' +
      '<button class="danger" value="confirm">Confirmar reset</button></div></form></dialog>');
    const dialog = root.lastElementChild;
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (dialog.returnValue !== 'confirm') return;
      try {
        save(scope, null);
        if (all || scope === active) {
          active = 0;
          chosenReport = null;
        }
        setNotice(all ? 'Todos os módulos foram resetados.' : 'PCP ' + scope + ' foi resetado.');
        navigate('inicio');
        document.querySelector(scope === 'all' ? '#modules-title' : '[data-mode="' + scope + '"]')?.focus();
      } catch (error) { setNotice(error.message); }
    }, { once: true });
    dialog.showModal();
  }
  function navigate(page) {
    if (location.hash === '#' + page) render();
    else location.hash = page;
  }
  let homeMode;
  function render() {
    let page = location.hash.slice(1);
    if (page === 'relatorio') {
      if (!game()) page = 'inicio';
      else if (game().period <= 24) page = 'resultados';
    } else if (!Object.hasOwn(tabs, page) || !game() && page !== 'inicio') page = 'inicio';
    document.body.classList.toggle('final-report-page', page === 'relatorio');
    document.title = page === 'relatorio' ? 'Relatório final · PCP ' + game().mode + ' · LSSP Web' :
      'LSSP Web | Simulador de produção';
    if (page === 'plano' && game().period > 24) page = 'resultados';
    nav.innerHTML = Object.entries(tabs).filter(([key]) => game() || key === 'inicio').map(([key, label]) =>
      '<a href="#' + key + '"' + (page === key || page === 'relatorio' && key === 'resultados' ? ' aria-current="page"' : '') + '>' + label + '</a>').join('');
    root.innerHTML = ({ inicio: home, plano: planning, engenharia: engineering, resultados: results, relatorio: finalReport })[page]();
  }
  function read(form) {
    const decision = structuredClone(draft());
    const raw = new FormData(form);
    for (const [name, value] of raw) {
      if (name === 'saturday') continue;
      const [key, index] = name.split('-');
      if (index !== undefined) decision[key][Number(index)] = value === '' ? (['cards', 'fixedCards', 'rawCards', 'planned', 'futurePlanned'].includes(key) ? null : 0) : Number(value);
      else decision[key] = name === 'priority' ? value : Number(value || 0);
    }
    decision.saturday = raw.has('saturday');
    return decision;
  }
  function submit(action, form) {
    if (!form.reportValidity()) return;
    const g = game();
    const d = read(form);
    if (action === 'simulate') {
      const next = LSSP.simulate(g, d);
      save(active, next);
      chosenReport = g.period;
      setNotice('Período ' + g.period + ' simulado e salvo neste navegador.');
      navigate('resultados');
      return;
    }
    if (action === 'suggest') {
      const quantities = LSSP.purchasing(g, d, LSSP.orderPlan(g, d));
      d.purchases = quantities.map(row => row.suggested);
    }
    save(active, { ...g, draft: d });
    setNotice(action === 'suggest' ? 'Sugestões de compras aplicadas.' : 'Plano recalculado e salvo.');
    render();
  }
  function download() {
    const header = ['Período','Receita (R$)','Resultado (R$)','Demanda (kg)','Vendido (kg)','Produzido (kg)'];
    const rows = game().records.map(r => [r.period, r.finance.revenue, r.result, LSSP.sum(r.demand), LSSP.sum(r.sold), LSSP.sum(r.produced)]);
    const csv = [header, ...rows].map(r => r.map(v => String(v).replace(/(\d)\.(\d)/g, '$1,$2')).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'lssp-pcp' + active + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  root.addEventListener('input', event => {
    const form = event.target.form;
    if (form?.id !== 'decision' || !form.checkValidity()) return;
    try { save(active, { ...game(), draft: read(form) }); }
    catch { setNotice('O navegador bloqueou o armazenamento local.'); }
  });
  root.addEventListener('change', event => {
    if (event.target.id === 'report') {
      chosenReport = Number(event.target.value);
      render();
      document.querySelector('#report')?.focus();
    }
  });
  root.addEventListener('submit', event => {
    if (event.target.id === 'reset-data' || event.target.id === 'aps-editor') return;
    event.preventDefault();
    try {
      if (event.target.id === 'start') {
        const formData = new FormData(event.target);
        const group = formData.get('group').trim();
        if (!group) { setNotice('Informe o nome do grupo.'); return; }
        save(homeMode, LSSP.create(homeMode, group, undefined, homeMode === 1 ? formData.get('company') : 'media'));
        active = homeMode;
        chosenReport = null;
        setNotice('');
        navigate('plano');
      }
      if (event.target.id === 'decision') submit('simulate', event.target);
    } catch (error) { setNotice(error.message); }
  });
  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    try {
      if (button.dataset.apsEdit !== undefined) {
        editOrder(button.dataset.apsEdit);
        return;
      }
      if (button.dataset.apsDelete !== undefined || button.dataset.action === 'auto-aps') {
        const g = game();
        const decision = read(document.querySelector('#decision'));
        if (button.dataset.action === 'auto-aps') decision.agenda = LSSP.autoAgenda(g, decision);
        else {
          decision.agenda ??= [];
          decision.agenda.splice(Number(button.dataset.apsDelete), 1);
        }
        save(active, { ...g, draft: decision });
        showAgenda(button.dataset.action === 'auto-aps' ? 'Agenda automática atualizada.' : 'Ordem devolvida ao saldo em aberto.');
        return;
      }
      if (button.dataset.reset) {
        const scope = button.dataset.reset === 'all' ? 'all' : Number(button.dataset.reset);
        if (scope === 'all' || saves[scope]) resetDialog(scope);
        return;
      }
      if (button.dataset.mode) {
        homeMode = Number(button.dataset.mode);
        if (saves[homeMode]) {
          active = homeMode;
          chosenReport = null;
          setNotice('');
          navigate(game().period > 24 ? 'resultados' : 'plano');
        } else {
          document.querySelector('#company-choice').hidden = homeMode !== 1;
          document.querySelector('#new-game').showModal();
        }
        return;
      }
      if (button.dataset.section) {
        const target = document.getElementById(button.dataset.section);
        target.querySelector('h2').focus({ preventScroll: true });
        target.scrollIntoView({ block: 'start' });
        return;
      }
      const action = button.dataset.action;
      if (action === 'cancel-order') button.closest('dialog').close();
      if (action === 'cancel') document.querySelector('#new-game').close();
      if (action === 'review' || action === 'suggest') submit(action, document.querySelector('#decision'));
      if (action === 'print') window.print();
      if (action === 'csv') download();
    } catch (error) { setNotice(error.message); }
  });
  try {
    const last = Number(sessionStorage.getItem('lssp-web:module'));
    if (saves[last]) active = last;
  } catch { /* Optional tab state. */ }
  window.addEventListener('hashchange', () => {
    try { sessionStorage.setItem('lssp-web:module', String(active)); } catch { /* Optional tab state. */ }
    render();
    document.querySelector('#main').focus();
  });
  render();
})();
