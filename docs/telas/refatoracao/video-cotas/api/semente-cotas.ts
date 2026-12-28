// O cenário do vídeo 2.6 (Cotas), versão de desktop: 1ª SB, dezembro de 2026, visto no dia da gravação. Tudo inventado.
// JES 190 de 200; CPRH 21 de 21, com reserva em 7 dias; Defensoria 26 de 28, com reserva em 13 dias; Bioma 149 de 150; PE Seguro 165 de 166. Todas acumulam para janeiro.
import type { Banco } from '../src/banco/banco.ts';

type Pedir = (metodo: string, caminho: string, corpo?: unknown) => Promise<any>;
const MES = '2026-12';
const dia = (n: number, mes = MES) => `${mes}-${String(n).padStart(2, '0')}`;

export async function semear({ banco, pedir, usuarioId }: { banco: Banco; pedir: Pedir; usuarioId: string }) {
  const um = async <T = { id: string }>(sql: string, p: unknown[] = []) => (await banco.query<T>(sql, p)).rows[0]!;
  const ins = async (tabela: string, o: Record<string, unknown>) => {
    const k = Object.keys(o);
    return (await um(`insert into ${tabela} (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(o))).id;
  };
  const sb = (await um("select id from unidade where sigla = '1ª SB'")).id;
  const U = `/api/unidades/${sb}`;

  // ---- serviços: os da carga de exemplo, mais o CPRH e a Operação Verão (que entra só para a cena de adicionar cota) ----
  const servico = async (nome: string) => {
    const s = await um('select id from servico where unidade_id = $1 and nome = $2', [sb, nome]);
    const turnos = (await banco.query<{ id: string; letra: string; inicio: string; fim: string }>("select id, letra, to_char(inicio, 'HH24:MI') as inicio, to_char(fim, 'HH24:MI') as fim from turno where servico_id = $1 order by letra", [s.id])).rows;
    return { id: s.id, t: Object.fromEntries(turnos.map((t) => [t.letra, t])) as Record<string, { id: string; inicio: string; fim: string }> };
  };
  const novoServico = async (nome: string, tipo: string, cor: string, operacao: string | null, turnos: [string, string, string][]) => {
    const id = await ins('servico', { unidade_id: sb, nome, tipo, operacao, cor, considera_voluntariado: true });
    for (const [letra, inicio, fim] of turnos) await ins('turno', { servico_id: id, letra, inicio, fim });
  };
  await novoServico('CPRH', 'pjes', '#178A80', null, [['A', '07:00', '19:00']]);
  await novoServico('Operação Verão', 'diaria', '#D9601A', 'Operação Verão', [['A', '08:00', '16:00']]);
  const pronto = await servico('Pronto'), jes = await servico('JES'), bioma = await servico('Bioma'), pe = await servico('PE Seguro'), def = await servico('Defensoria'), cprh = await servico('CPRH');

  // ---- funções e modelos de guarnição ----
  const F: Record<string, string> = {};
  for (const nome of ['Chefe', 'Motorista', 'Combatente', 'Resgatista', 'Guarda-vidas', 'Socorrista', 'Auxiliar']) F[nome] = await ins('funcao', { unidade_id: sb, nome });
  const modelo = async (nome: string, tipoViatura: string | null, prioridade: number | null, funcoes: [string, number, number][]) =>
    (await pedir('POST', `${U}/guarnicoes`, { nome, vigencia: '2026-01', versao: { viatura: null, tipoViatura, prioridade, ativa: true, composicao: funcoes.map(([f, minimo, maximo]) => ({ funcaoId: F[f], minimo, maximo, cnhExigida: null })) } })).id as string;
  const G = {
    incendio: await modelo('Incêndio', 'ABT', 1, [['Chefe', 1, 1], ['Motorista', 1, 1], ['Combatente', 2, 2]]),
    resgate: await modelo('Resgate', 'AR', 2, [['Chefe', 1, 1], ['Motorista', 1, 1], ['Resgatista', 1, 1]]),
    salvamento: await modelo('Salvamento', 'ABSA', 3, [['Chefe', 1, 1], ['Motorista', 1, 1], ['Guarda-vidas', 1, 1]]),
    florestal: await modelo('Incêndio Florestal', 'ABSL', 4, [['Chefe', 1, 1], ['Motorista', 1, 1], ['Combatente', 1, 1]]),
    peSeguro: await modelo('PE-Seguro', 'AR', 5, [['Chefe', 1, 1], ['Motorista', 1, 1], ['Socorrista', 1, 1]]),
    defensoria: await modelo('Defensoria', null, null, [['Chefe', 1, 1], ['Auxiliar', 1, 1]]),
    cprh: await modelo('CPRH', null, null, [['Chefe', 1, 1], ['Motorista', 1, 1], ['Auxiliar', 1, 1]]),
  };

  // ---- escalas: os serviços e as guarnições de cada horário ----
  const escala = async (nome: string, servicoIds: string[], itens: { guarnicaoId: string; inicio: string; fim: string }[]) => {
    const id = (await pedir('POST', `${U}/escalas`, { nome })).id as string;
    await pedir('PUT', `/api/escalas/${id}/servicos`, { servicoIds });
    for (const mes of ['2026-12']) await pedir('PUT', `/api/escalas/${id}/vinculos/${mes}`, { itens });
    return id;
  };
  const nas = (g: string, ...f: [string, string][]) => f.map(([inicio, fim]) => ({ guarnicaoId: g, inicio, fim }));
  const DIA: [string, string] = ['08:00', '20:00'], NOITE: [string, string] = ['20:00', '08:00'];
  const T8: [string, string][] = [['00:00', '08:00'], ['08:00', '16:00'], ['16:00', '00:00']];
  const E = {
    ordinario: await escala('Ordinário', [pronto.id, jes.id], [...nas(G.incendio, DIA, NOITE), ...nas(G.resgate, DIA, NOITE), ...nas(G.salvamento, DIA, NOITE)]),
    bioma: await escala('Bioma', [bioma.id], nas(G.florestal, ...T8)),
    pe: await escala('PE Seguro', [pe.id], nas(G.peSeguro, ...T8)),
    defensoria: await escala('Defensoria', [def.id], nas(G.defensoria, ['07:00', '19:00'])),
    cprh: await escala('CPRH', [cprh.id], nas(G.cprh, ['07:00', '19:00'])),
  };

  // ---- quem é quem: as equipes do Pronto e o Adm ----
  const militares = (await banco.query<{ id: string; equipe: string | null }>(
    `select m.id, e.nome as equipe from militar m join rastreio r on r.militar_id = m.id and r.unidade_id = $1 left join equipe e on e.id = r.equipe_id
      where m.matricula like '1000%' order by m.matricula`, [sb])).rows;
  const equipes = ['Alfa', 'Bravo', 'Charlie', 'Delta'].map((n) => militares.filter((m) => m.equipe === n).map((m) => m.id));
  const todos = militares.map((m) => m.id);

  // ---- as alocações de dezembro ----
  let n = 0, gira = 0;
  const conta: Record<string, number> = {};
  const alocar = async (militar: string, esc: string, s: { id: string }, turnoId: string, data: string, g: string, funcao: string) => {
    await ins('alocacao', { militar_id: militar, escala_id: esc, servico_id: s.id, turno_id: turnoId, data, guarnicao_id: g, funcao_id: F[funcao], origem: 'manual' });
    n++; conta[s.id] = (conta[s.id] ?? 0) + 1;
  };
  // os dias úteis de dezembro (sem sábado, domingo, o Natal e a véspera): os 13 primeiros são os da Defensoria, e a cada três dias úteis há CPRH
  const uteis = Array.from({ length: 31 }, (_, i) => i + 1).filter((d) => { const s = new Date(`${dia(d)}T12:00:00Z`).getUTCDay(); return s !== 0 && s !== 6 && d !== 24 && d !== 25; });
  // a Defensoria tem reserva de 2 militares em 13 dias, todos já escalados; sobram 2 da cota de 28, que a cena dos Dias da cota reserva no dia 30
  const DEF_ESCALADOS = [1, 2, 3, 4, 7, 9, 10, 11, 14, 15, 16, 17, 18];
  const DEF_METAS = DEF_ESCALADOS;
  const CPRH_DIAS = uteis.filter((_, i) => i % 3 === 1).slice(0, 7);
  const SLOTS: [string, string][] = [[G.incendio, 'Chefe'], [G.incendio, 'Motorista'], [G.incendio, 'Combatente'], [G.incendio, 'Combatente'], [G.resgate, 'Chefe'], [G.resgate, 'Motorista'], [G.resgate, 'Resgatista'], [G.salvamento, 'Chefe'], [G.salvamento, 'Motorista'], [G.salvamento, 'Guarda-vidas']];
  for (let d = 1; d <= 31; d++) {
    const data = dia(d);
    const ocupados = new Set<string>();
    const proximo = () => { for (let k = 0; k < todos.length; k++) { const m = todos[(gira + k) % todos.length]!; if (!ocupados.has(m)) { gira = (gira + k + 1) % todos.length; ocupados.add(m); return m; } } throw new Error('faltou militar'); };
    // o Pronto: a equipe do dia, 24 horas (turnos A e B), nas sete primeiras funções (em dois dias, em seis)
    const equipe = equipes[d % 4]!;
    const doPronto = d === 6 || d === 20 ? 6 : 7;
    for (let i = 0; i < doPronto; i++) {
      const m = equipe[i]!; ocupados.add(m);
      for (const letra of ['A', 'B']) await alocar(m, E.ordinario, pronto, pronto.t[letra]!.id, data, SLOTS[i]![0], SLOTS[i]![1]);
    }
    for (const m of equipe) ocupados.add(m);
    // o JES fecha as funções que sobraram, uma pessoa de dia e outra de noite
    for (let i = doPronto; i < SLOTS.length; i++) for (const letra of ['A', 'B']) await alocar(proximo(), E.ordinario, jes, jes.t[letra]!.id, data, SLOTS[i]![0], SLOTS[i]![1]);
    // a Defensoria e o CPRH, de 07h às 19h
    if (DEF_ESCALADOS.includes(d)) for (const f of ['Chefe', 'Auxiliar']) await alocar(proximo(), E.defensoria, def, def.t.A!.id, data, G.defensoria, f);
    if (CPRH_DIAS.includes(d)) for (const f of ['Chefe', 'Motorista', 'Auxiliar']) await alocar(proximo(), E.cprh, cprh, cprh.t.A!.id, data, G.cprh, f);
    // o Bioma: o turno das 08h todo dia, o das 16h em 18 dias e dois serviços de madrugada
    const tresFuncoes = ['Chefe', 'Motorista', 'Combatente'];
    for (const f of tresFuncoes) await alocar(proximo(), E.bioma, bioma, bioma.t.B!.id, data, G.florestal, f);
    if (d % 5 !== 0 && d % 7 !== 0 && d <= 26) for (const f of tresFuncoes) await alocar(proximo(), E.bioma, bioma, bioma.t.C!.id, data, G.florestal, f);
    if (d === 12 || d === 19) await alocar(proximo(), E.bioma, bioma, bioma.t.A!.id, data, G.florestal, 'Chefe');
    // o PE Seguro: o turno das 08h todo dia e o das 16h em 24 dias
    for (const f of ['Chefe', 'Motorista', 'Socorrista']) await alocar(proximo(), E.pe, pe, pe.t.B!.id, data, G.peSeguro, f);
    if (d % 4 !== 0) for (const f of ['Chefe', 'Motorista', 'Socorrista']) await alocar(proximo(), E.pe, pe, pe.t.C!.id, data, G.peSeguro, f);
  }

  // ---- as cotas ----
  const cota = async (mes: string, s: { id: string }, quantidade: number, prioridade: number, acumula = true) => (await pedir('POST', `${U}/cotas`, { mes, servicoId: s.id, quantidade, prioridade, acumula })).id as string;
  // novembro: a Defensoria com os mesmos dias reservados (é de onde o "Copiar dias de novembro" do calendário copiaria); não acumula, para dezembro começar sem sobra
  const defNov = await cota('2026-11', def, 26, 1, false);
  await pedir('PUT', `/api/cotas/${defNov}/dias`, { dias: DEF_ESCALADOS.map((d) => ({ data: dia(d, '2026-11'), minimo: 2, maximo: null })) });
  await cota(MES, jes, 200, 1);
  const cprhDez = await cota(MES, cprh, 21, 2);
  await pedir('PUT', `/api/cotas/${cprhDez}/dias`, { dias: CPRH_DIAS.map((d) => ({ data: dia(d), minimo: 3, maximo: null })) });
  const defDez = await cota(MES, def, 28, 3);
  await cota(MES, bioma, 150, 4);
  await cota(MES, pe, 166, 5);
  await pedir('PUT', `/api/cotas/${defDez}/dias`, { dias: DEF_METAS.map((d) => ({ data: dia(d), minimo: 2, maximo: null })) });

  // quem grava é gestor do 2º GB: abre na 1ª SB (onde está lotado) e alcança as cotas das unidades de baixo
  await banco.query("update papel_usuario set papel = 'gestor', unidade_id = (select id from unidade where sigla = '2º GB') where usuario_id = $1", [usuarioId]);

  // a meta do dia da gravação (o Efetivo do dia abre nele) e as cinco escalas de dezembro publicadas
  const agora = new Date();
  const hoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
  if (!hoje.startsWith(MES)) throw new Error(`O cenário é de dezembro de 2026 e hoje é ${hoje}: troque o mês do cenário antes de gravar.`);
  await pedir('PUT', `${U}/meta-do-dia/${hoje}`, { guarnicoes: [G.incendio, G.resgate, G.salvamento, G.florestal, G.peSeguro] });
  for (const id of Object.values(E)) { await pedir('POST', `/api/escalas/${id}/mes/${MES}/previa`); await pedir('POST', `/api/escalas/${id}/mes/${MES}/publicar`); }

  const nomes = { [jes.id]: 'JES', [cprh.id]: 'CPRH', [def.id]: 'Defensoria', [bioma.id]: 'Bioma', [pe.id]: 'PE Seguro', [pronto.id]: 'Pronto' };
  console.log('alocações:', n, Object.entries(conta).map(([k, v]) => `${nomes[k]} ${v}`).join(', '));
  return { sb, E, G, usuarioId };
}
