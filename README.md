# LSSP Web

Simulador educacional da fábrica de malhas descrita nos manuais operacionais do LSSP. O código usa HTML5, CSS e JavaScript sem dependências, servidor de aplicação ou banco de dados.

## Executar

Abra `index.html` no navegador. Para usar uma origem local estável, sirva a raiz do projeto com `python3 -m http.server 8080` e acesse `http://localhost:8080`. O navegador guarda o plano em edição e os resultados dos três módulos na chave `lssp-web:v1` do `localStorage`. Use sempre a mesma origem para retomar o progresso.

## Módulos

| Módulo | Horizonte | Decisões |
| --- | --- | --- |
| PCP1 | Meses 13–24 | Previsão, plano de produção, compras, turnos, terceirização e mudanças na capacidade futura |
| PCP2 | Semanas 13–24 | Plano mestre por família e cor, necessidades líquidas, compras e prioridade de sequenciamento |
| PCP3 | Semanas 13–24 | Dimensionamento de cartões, reposição puxada, compras e capacidade semanal |

Os relatórios mostram estoques, produção, vendas perdidas, ordens executadas e resultado financeiro. O histórico pode ser exportado em CSV e os relatórios individuais podem ser impressos pelo navegador.

## Origem e cobertura

`scenarios.js` contém dados extraídos diretamente dos três arquivos `LSSP_PCP*_2007.mde`: cadastro de itens, estrutura de materiais, taxas das fases, históricos e parâmetros de demanda, preços e estoques de abertura. Os manuais operacionais na pasta `legacy/BASE` orientaram a implementação dos fluxos. Os binários legados ficam em `legacy/`.

O motor é uma reconstrução das regras documentadas. A lógica executável compilada do Access não foi recuperada. Os sorteios, o APS por capacidade diária, os disparos Kanban, os prazos e alguns cálculos financeiros representam aproximações e podem produzir resultados diferentes do original. A interface foi criada para a web.

### Revisão das regras pelos manuais

| Fonte | Comportamento na versão web |
| --- | --- |
| PCP1, dinâmica, demanda, compras e capacidade | Estruturas iniciais pequena, média ou grande. Previsão e programação de produção/compras até o mês 24. Bloqueio quando a capacidade planejada é insuficiente. Projeção financeira antes da simulação e custeio da compra mensal pela quantidade efetivamente recebida. |
| PCP2, planejamento-mestre, MRP e APS | Previsão móvel de seis semanas, projeção de capacidade em turnos normais, PMP automático ou digitado por malha e necessidade por fase. Lotes de 120 kg para acabamento/fixação e 30 kg para malha crua. Agenda por tear, jet e rama, com sequência automática, edição manual e saldo em aberto. |
| PCP3, dimensionamento Kanban | Metas separadas para SMA, SMP e SMC, com horizonte de 1, 2 ou 4 semanas, dias de cobertura, segurança e ajuste de cartões. O consumo e as metas de estoque disparam reposição. Fixação precede o acabamento e há reposição também das malhas cruas. |
| PCP2 e PCP3, compras, simulação e balancete | Fios em múltiplos de 5 kg com prazo de duas semanas, ponto de pedido para corantes e vendas antes da produção nos cinco dias úteis. Armazenagem semanal, multa por contrato, emissão de ordens, horas extras por recurso utilizado e terceirização em blocos disponíveis. |

A parametrização Kanban individual por item e o algoritmo exato de demanda do executável original seguem como diferenças. O quadro de erro usa os desvios históricos e simulados anteriores para calcular o limite de quatro MAD. Os resultados já registrados conservam os valores calculados na versão usada quando foram simulados. As regras revisadas valem a partir do próximo período.


### PCP2 confrontado com o Access

A coleta do Access Runtime 2013, com os relatórios da semana 13 e o MRP antes e depois na semana 14, distingue três estados: **recebimento congelado**, **liberação MRP** e **agenda emitida**. O recebimento do período atual entra no saldo projetado. O PMP da próxima semana alimenta as liberações atuais. A agenda começa vazia a cada semana e pode ser gerada ou editada explicitamente; mudar a previsão preserva recebimentos já programados.

O cenário inicial de novas partidas usa os saldos operacionais do SMA e SMC da tela SuperMercados da semana 13. Os recebimentos do SMA foram inferidos a partir do saldo operacional e do lote de abertura de 120 kg por item, demonstrado na tela de MRP de Colmeia Branca. Mantivemos os dados extraídos dos MDEs para os parâmetros não cobertos pela coleta. O lote de segurança padrão é de 120 kg. Partidas existentes conservam os saldos, o histórico e as agendas já gravados. Os novos recebimentos passam a ser registrados ao fechar um período.

A reprodução de referência usa a demanda observada da semana 13. Com a divisão por cinco e o arredondamento diário por SKU, o motor reproduz a receita de vendas de R$ 225.050,00 e a ausência de vendas perdidas do Access. Na semana 14, a linha de Colmeia Branca reproduz a manutenção do recebimento em 600 kg, o saldo projetado de −42 kg e a liberação recalculada de 840 kg. Esse é um teste de comportamento com dados observados, independente do sorteio aleatório.

O APS valida turnos, sobreposições, dependência jet–rama e disponibilidade dos insumos intermediários. Ordens de malharia continuam no turno seguinte e entregam lotes de 30 kg à medida que são concluídos. Na rama, a preparação é de 0,10 hora por lote. No jet, a carga padrão é de 0,50 hora, com duas horas adicionais na troca entre cores de acabamento.

### Reprodução da agenda da semana 13

Foram reproduzidas as 67 ordens dos relatórios do Access, respeitando dias, máquinas e horários. Os estoques iniciais de fios e os recebimentos do cenário foram reconciliados pelos dados dos módulos originais e pelas compras observadas. A cobrança de fios regulares ocorre no recebimento, e a taxa de emissão de compra emergencial é consolidada por insumo no PCP2. A reprodução gera os mesmos recebimentos de acabamento e malha crua da semana 14 que aparecem na coleta.

Com as ordens e a demanda observadas, a versão web chega a R$ 9.653,60 de resultado, contra R$ 9.615,09 no Access. A diferença de R$ 38,51 está na avaliação da armazenagem, de R$ 13.971,40 no web e R$ 14.009,91 no Access. Os demais itens comparados do balancete coincidem nos centavos exibidos. A agenda automática agora cobre todo o volume de malharia, fixação e acabamento desse cenário, com uma distribuição de horários própria. A comparação com a semana 14 e a validação do sorteio original seguem pendentes.

### Reprodução da semana 14 e revisão da armazenagem

Os relatórios do Access permitiram repetir as 70 ordens e a demanda observada das semanas 13–14. O PCP2 agora avalia as malhas com sete pontos de estoque (abertura e seis fechamentos diários) e a matéria-prima pela média de abertura e fechamento. Ao abrir a semana, arredonda os saldos de matéria-prima em quilos inteiros. A troca entre cores no jet usa duas horas no lugar do setup normal de 30 minutos.

Na semana 14, o web reproduz todos os saldos diários de malha fixada e acabada da reconstrução da coleta. A diferença remanescente de R$ 2,78 está na projeção diária da malha crua. A armazenagem fica em R$ 15.289,63 no web e R$ 15.292,41 no Access. O resultado operacional é de −R$ 305.067,13 no web e −R$ 305.069,91 no Access. A mesma regra de média atualiza a reprodução da semana 13 para R$ 9.601,80 de resultado no web, contra R$ 9.615,09 no Access. A sequência aleatória original continua sem validação; o teste roda com a demanda observada.

### Reaproveitamento dos teares de apoio

O APS mantém a preferência pelo tear da família. Ao distribuir o excedente, tenta ocupar primeiro um tear de apoio que já recebeu outra ordem, desde que o setup e a produção caibam no calendário. Se a distribuição reduzir a cobertura de algum item de malharia, fixação ou acabamento, volta à distribuição de referência.

No cenário da semana 15 coletado no Access, os 330 kg excedentes de Maxim passam para o tear 4 e o tear 5 fica livre para terceirização. A receita de terceirização passa de R$ 10.500,00 a R$ 12.600,00, igual à observada no Access. As agendas automáticas das semanas 13 a 15 cobrem todas as liberações nos cenários usados para comparação.

### Antecipação de produção no PCP2

Uma ordem de fixação pode requisitar malha crua de ordens de malharia já emitidas para a semana. A venda pode recorrer ao acabamento já programado do mesmo item, até a quantidade disponível. Se a malha acabada comprometida for insuficiente, a diferença continua como venda perdida. A antecipação é cobrada a R$ 50/kg e reduz os recebimentos da semana seguinte, sem reduzir o volume industrial executado nas ordens.

Com a agenda e a demanda do Access na semana 16, o web reproduz 480 kg de malha crua e 635 kg de acabadas antecipados, receita de R$ 263.725,00 e custo de produção extra de R$ 55.750,00, sem vendas perdidas. Com a agenda do Access, o resultado operacional web fica em −R$ 386.531,31, contra −R$ 386.535,00 no original. Ainda há diferenças no cálculo de armazenagem, no MRP de Maxim Crua (120 kg na semana 16) e nos horários da agenda automática.


### Limite de antecipação para vendas dos dias úteis

A reposição extra de malha acabada atende às vendas de segunda a sexta com acabamentos previstos para esses cinco dias. Produção de sábado permanece no recebimento seguinte. A regra foi testada com as agendas e a demanda registradas no Access nas semanas 16 e 17. Na semana 17, Colmeia Branca vendeu 765 kg, perdeu 105 kg, antecipou 360 kg e transferiu 480 kg para o recebimento da semana 18, como no Access. O teste verifica o limite semanal de antecipação. A ordem exata em que o Access atribui a produção extra a cada dia útil ainda não foi observada.

### Regressão do rateio por cor no PCP2

No planejamento, as quantidades de branco e azul são arredondadas separadamente e o restante da previsão da família é atribuído ao verde. Para verificar o rateio do horizonte de seis semanas e as liberações de malharia, fixação e acabamento contra as coletas das semanas 15, 16 e 17, execute `node --test tests/pcp2.test.cjs`.

### Conciliação inicial do PCP3

Na coleta da semana 13, ficou confirmado que a venda diária usa o arredondamento de um quinto da demanda por cor. Os custos regulares de fios consideram os recebimentos de 2.100 kg de algodão e 1.620 kg de sintético da semana, mesmo quando o MRP emite novos pedidos com outras quantidades. O rateio da previsão também arredonda branco e azul separadamente e atribui o saldo ao verde. Na previsão, empates de meio quilo são arredondados para o inteiro par. Com essas regras, o web reproduz o atendimento por item, a receita de R$ 231.600,00 e o custo regular de compras de R$ 8.250,00.

A coleta registra 15 ordens que começam no dia seguinte à emissão e 35 ordens de fixação ou acabamento que passam pelo jet e pela rama em dias diferentes.

### Cartões em produção no PCP3

O PCP3 prioriza o início no dia da emissão e pode reservar o turno do dia seguinte dentro do calendário da semana. A emissão baixa os insumos e mantém o cartão vinculado à ordem até a conclusão. Malha crua entra no SMC quando a ordem no tear termina. Malhas fixadas e acabadas entram no SMP e no SMA ao final da operação na rama, que pode ocorrer depois do dia do jet. Quando habilitado, o sábado tem capacidade para reposições e nenhuma venda.

Em Resultados, o histórico diário do Kanban apresenta estoque e cartões propostos, no supermercado, no quadro, emitidos, em produção no fechamento e concluídos. A tabela de operações mostra o dia da emissão e o dia na máquina. O teste da semana 13 cobre a trajetória de Colmeia Azul registrada no Access e a baixa do insumo de uma ordem de Piquet Branca com início no dia seguinte.

No PCP3, o primeiro lote do dia em cada jet usa 30 minutos de setup. Depois de tingir, o jet usa duas horas de setup para uma purga ou troca de cor no mesmo dia. Essa regra reproduz os tempos registrados nas 58 operações de jet exportadas do Access para a semana 13.

A fila de fixação prioriza a família com mais cartões pendentes. A prioridade é recalculada a cada emissão, com desempate por Colmeia, Piquet e Maxim. Aplicada aos quadros diários exportados do Access, a regra reproduz a sequência das 29 fixações da semana 13 e das 28 da semana 14. O tamanho dos quadros ainda diverge. Na abertura de segunda-feira da semana 14, o web calcula quatro cartões de fixação de Colmeia e o Access registra três.

Na semana 14, os 56 setups dos jets seguem a regra observada na semana 13. De 105 registros de Kanban por item e dia, 96 emissões e 80 conclusões coincidem com o Access. A semana produz 3.480 kg de malha acabada no web e 3.360 kg no Access.

As compras emergenciais são agrupadas por insumo para a cobrança da taxa de emissão. Na semana 14, o Access registra R$ 3.000,00 em taxas, referentes a duas compras regulares e quatro emergenciais. O web reproduz esse valor. O custo emergencial do web é R$ 6.000,00 maior devido a 2,4 kg adicionais de corante branco.
