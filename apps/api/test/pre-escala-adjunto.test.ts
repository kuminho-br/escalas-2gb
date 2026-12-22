import { nenhumaGuarnicaoComAFuncao, SEM_FUNCAO_DO_ADJUNTO, somarMeses, vagaDoAdjuntoVazia } from 'contratos';
import { diasDoMes } from 'dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { planejarPreEscala, type AlocacaoPlanejada } from '../src/escala/pre-escala.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { equipePadrao, inserir, situacaoDoMilitar } from './banco-teste.ts';

// 6.163 (RN-139): a pré-escala põe o militar mais antigo do Pronto do dia na vaga do adjunto de dia (o graduado de dia). Cenário fictício (D7): a seção com o ciclo de 4 equipes
// (a Alfa no dia 1, e daí a cada 4 dias), Pronto A (08h–20h) e B (20h–08h), a guarnição GD (Graduado de dia 1–1) e a ABT (Combatente 1–2) nas duas faixas. A função "Graduado de dia"
// é da unidade de cima (o 2º GB), e é ela que o cadastro das Instruções do 2º GB escolhe. Alfa: CB LIMA (o mais antigo), SD ROCHA e SD DIAS, nesta antiguidade.
let api: ApiDeTeste;
let escala: string;
let escalaDuas: string;
let escalaComCnh: string;
let escalaSemGd: string;
let escalaCnhD: string;
let pronto: string;
let turnoA: string;
let turnoB: string;
let gd: string;
let gd2: string;
let gdCnh: string;
let gdCnhD: string;
let abt: string;
let graduado: string;
let combatente: string;
const equipe: Record<string, string> = {};
const militar: Record<string, string> = {};
const atual = hojeRecife().slice(0, 7);
const mes = somarMeses(atual, 1);
const mes2 = somarMeses(mes, 1);
const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;
const A = { inicio: '08:00', fim: '20:00' };
const B = { inicio: '20:00', fim: '08:00' };
// os dias da Alfa (a equipe do dia 1, num ciclo de 4)
const diasDaAlfa = diasDoMes(mes).filter((_, i) => i % 4 === 0);

let seq = 0;
async function criarMilitar(nome: string, o: { posto: string; equipe?: string | null; antiguidade: number; cnh?: string[]; jornada?: 'pronto' | 'adm'; quadro?: string }) {
  seq++;
  const posto = (await api.banco.query<{ id: string }>('select id from posto_grad where sigla = $1', [o.posto])).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', {
    matricula: `10${String(6300 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, motorista: (o.cnh ?? []).length > 0, cnh: o.cnh ?? [], voluntario_pjes: false, antiguidade: o.antiguidade, de_teste: true,
  });
  const quadro = o.quadro ? (await api.banco.query<{ id: string }>('select id from quadro where sigla = $1', [o.quadro])).rows[0]!.id : null;
  await inserir(api.banco, 'rastreio', {
    militar_id: militar[nome], unidade_id: api.ids.secao, equipe_id: o.equipe === undefined ? equipe.Alfa : o.equipe, jornada: o.jornada ?? 'pronto', desde: `${atual}-01`,
    situacao_id: await situacaoDoMilitar(api.banco, 'Ativa'), quadro_id: quadro,
  });
}
const nomeDe = (id: string) => Object.entries(militar).find(([, v]) => v === id)![0];
/** quem a pré-escala pôs na função do adjunto no dia e turno (e em que guarnição) */
const adjuntoNo = (novas: AlocacaoPlanejada[], d: string, turnoId: string) =>
  novas.filter((x) => x.data === d && x.turnoId === turnoId && x.funcaoId === graduado).map((x) => ({ nome: nomeDe(x.militarId), guarnicaoId: x.guarnicaoId }));
const planejar = (escalaId = escala) => planejarPreEscala(api.banco, escalaId, mes, equipe.Alfa!, api.ids.secao);
const configurar = (funcaoAdjuntoId: string | null) => api.pedir('gestorGb', 'PUT', `/api/unidades/${api.ids.gb}/funcao-do-adjunto`, { funcaoAdjuntoId });

beforeAll(async () => {
  api = await montarApi();
  for (const nome of ['Alfa', 'Bravo', 'Charlie', 'Delta']) equipe[nome] = await equipePadrao(api.banco, nome);
  graduado = await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Graduado de dia' });
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  pronto = ((await (await api.pedir('escalante', 'POST', `${secao()}/servicos`, { nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json()) as { id: string }).id;
  turnoA = (await (await api.pedir('escalante', 'POST', `/api/servicos/${pronto}/turnos`, { letra: 'A', ...A })).json()).turnos[0].id;
  turnoB = (await (await api.pedir('escalante', 'POST', `/api/servicos/${pronto}/turnos`, { letra: 'B', ...B })).json()).turnos.find((t: { letra: string }) => t.letra === 'B').id;
  const guarnicao = async (nome: string, prioridade: number, composicao: unknown[]) =>
    (await (await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, { nome, vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade, ativa: true, composicao } })).json()).id as string;
  gd = await guarnicao('GD', 1, [{ funcaoId: graduado, minimo: 1, maximo: 1, cnhExigida: null }]);
  gd2 = await guarnicao('GD2', 2, [{ funcaoId: graduado, minimo: 1, maximo: 1, cnhExigida: null }]);
  gdCnh = await guarnicao('GD com CNH', 3, [{ funcaoId: graduado, minimo: 1, maximo: 1, cnhExigida: 'B' }]);
  gdCnhD = await guarnicao('GD com CNH D', 5, [{ funcaoId: graduado, minimo: 1, maximo: 1, cnhExigida: 'D' }]);
  abt = await guarnicao('ABT', 4, [{ funcaoId: combatente, minimo: 1, maximo: 2, cnhExigida: null }]);
  const novaEscala = async (nome: string, vinculos: unknown[], ordem?: [string, string, number][]) => {
    const id = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome })).json()).id as string;
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${id}/servicos`, { servicoIds: [pronto] })).status).toBe(200);
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${id}/vinculos/${mes}`, { itens: vinculos })).status).toBe(200);
    if (ordem) expect((await api.pedir('escalante', 'PUT', `/api/escalas/${id}/ordem/${mes}`, { itens: ordem.map(([guarnicaoId, funcaoId, vaga]) => ({ guarnicaoId, funcaoId, vaga })) })).status).toBe(200);
    return id;
  };
  escala = await novaEscala('Ordinário', [{ guarnicaoId: abt, ...A }, { guarnicaoId: abt, ...B }, { guarnicaoId: gd, ...A }, { guarnicaoId: gd, ...B }]);
  // a GD2 vem antes da GD na ordem de escalação desta escala: é a primeira na Escala do mês
  escalaDuas = await novaEscala('Ordinário de duas', [{ guarnicaoId: gd, ...A }, { guarnicaoId: gd, ...B }, { guarnicaoId: gd2, ...A }, { guarnicaoId: gd2, ...B }], [[gd2, graduado, 1], [gd, graduado, 1]]);
  escalaComCnh = await novaEscala('Ordinário com CNH', [{ guarnicaoId: gdCnh, ...A }, { guarnicaoId: gdCnh, ...B }]);
  escalaSemGd = await novaEscala('Ordinário sem GD', [{ guarnicaoId: abt, ...A }, { guarnicaoId: abt, ...B }]);
  // ninguém da Alfa tem a CNH D: a vaga não cabe em ninguém
  escalaCnhD = await novaEscala('Ordinário com CNH D', [{ guarnicaoId: gdCnhD, ...A }, { guarnicaoId: gdCnhD, ...B }]);
  await criarMilitar('LIMA', { posto: 'CB', antiguidade: 9 });
  await criarMilitar('ROCHA', { posto: 'SD', antiguidade: 1, cnh: ['B'] });
  await criarMilitar('DIAS', { posto: 'SD', antiguidade: 2 });
});
afterAll(async () => {
  await api.fechar();
});

describe('sem a função do adjunto nas Configurações da escala (decisão 2)', () => {
  it('ninguém recebe a vaga, e a prévia avisa uma vez só, sem repetir dia a dia', async () => {
    const { previa, novas } = await planejar();
    expect(novas.filter((x) => x.funcaoId !== null)).toEqual([]);
    expect(previa.avisos.filter((a) => a === SEM_FUNCAO_DO_ADJUNTO)).toHaveLength(1);
    expect(previa).toMatchObject({ adjuntos: 0, funcaoDoAdjunto: null });
  });
});

describe('com o "Graduado de dia" escolhido no 2º GB (herdado pela seção)', () => {
  it('o mais antigo do Pronto do dia sai nos turnos A e B com a guarnição e a função; os outros, sem vaga; os dias sem ninguém do Pronto viram uma linha só (Review Focus 1)', async () => {
    expect((await configurar(graduado)).status).toBe(200);
    const { previa, novas } = await planejar();
    for (const d of diasDaAlfa) {
      expect(adjuntoNo(novas, d, turnoA)).toEqual([{ nome: 'LIMA', guarnicaoId: gd }]);
      expect(adjuntoNo(novas, d, turnoB)).toEqual([{ nome: 'LIMA', guarnicaoId: gd }]);
    }
    expect(novas.filter((x) => x.funcaoId !== null && x.militarId !== militar.LIMA)).toEqual([]);
    expect(novas.filter((x) => x.militarId === militar.ROCHA && x.data === dia(1)).map((x) => [x.guarnicaoId, x.funcaoId])).toEqual([[null, null], [null, null]]);
    expect(previa).toMatchObject({ adjuntos: diasDaAlfa.length, funcaoDoAdjunto: 'Graduado de dia' });
    // as equipes Bravo, Charlie e Delta não têm militares: nesses dias a vaga fica vazia, e a prévia diz isso uma vez, contando dias
    expect(previa.avisos.filter((a) => a === SEM_FUNCAO_DO_ADJUNTO || a.includes('graduado de dia'))).toEqual([vagaDoAdjuntoVazia(diasDoMes(mes).length - diasDaAlfa.length, 'Graduado de dia')]);
  });

  it('duas guarnições com a função na escala: vale a primeira na ordem da Escala do mês', async () => {
    const { novas } = await planejar(escalaDuas);
    expect(adjuntoNo(novas, dia(1), turnoA)).toEqual([{ nome: 'LIMA', guarnicaoId: gd2 }]);
    expect(adjuntoNo(novas, dia(1), turnoB)).toEqual([{ nome: 'LIMA', guarnicaoId: gd2 }]);
  });

  it('o mais antigo sem a CNH que a vaga exige: vai o próximo por antiguidade que a tem (decisão C)', async () => {
    const { novas } = await planejar(escalaComCnh);
    expect(adjuntoNo(novas, dia(1), turnoA)).toEqual([{ nome: 'ROCHA', guarnicaoId: gdCnh }]);
    expect(novas.find((x) => x.militarId === militar.LIMA && x.data === dia(1) && x.turnoId === turnoA)).toMatchObject({ guarnicaoId: null, funcaoId: null });
  });

  it('a vaga já ocupada à mão no dia 5, turno A: ninguém mais recebe a função ali; no turno B, que está livre, vai o mais antigo (decisão B)', async () => {
    await inserir(api.banco, 'alocacao', { militar_id: militar.DIAS, escala_id: escala, servico_id: pronto, turno_id: turnoA, data: dia(5), origem: 'manual', guarnicao_id: gd, funcao_id: graduado });
    const { novas } = await planejar();
    expect(adjuntoNo(novas, dia(5), turnoA)).toEqual([]);
    expect(adjuntoNo(novas, dia(5), turnoB)).toEqual([{ nome: 'LIMA', guarnicaoId: gd }]);
  });

  it('nenhuma guarnição da escala tem a função: a frase sai uma vez, e a linha da vaga vazia não aparece (ponto 2 da revisão)', async () => {
    const { previa, novas } = await planejar(escalaSemGd);
    expect(novas.filter((x) => x.funcaoId !== null)).toEqual([]);
    expect(previa.avisos.filter((a) => a.includes('graduado de dia'))).toEqual([nenhumaGuarnicaoComAFuncao('Graduado de dia')]);
    expect(previa).toMatchObject({ adjuntos: 0, funcaoDoAdjunto: 'Graduado de dia' });
  });

  it('ninguém cabe na vaga (a CNH D que ninguém tem): ela fica vazia, e a prévia conta os dias numa linha só', async () => {
    const { previa, novas } = await planejar(escalaCnhD);
    expect(novas.filter((x) => x.funcaoId !== null)).toEqual([]);
    expect(previa.avisos.filter((a) => a.includes('ficou vazia'))).toEqual([vagaDoAdjuntoVazia(diasDoMes(mes).length, 'Graduado de dia')]);
    expect(previa.adjuntos).toBe(0);
  });

  it('o afastado no dia não é escalado nem conta como mais antigo (Review Focus 5)', async () => {
    const tipo = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'Férias'")).rows[0]!.id;
    await inserir(api.banco, 'afastamento', { militar_id: militar.LIMA, tipo_afastamento_id: tipo, inicio: dia(13), fim: dia(13) });
    const { novas, previa } = await planejar();
    expect(adjuntoNo(novas, dia(13), turnoA)).toEqual([{ nome: 'ROCHA', guarnicaoId: gd }]);
    expect(previa.avisos.filter((a) => a.includes('LIMA'))).toEqual([]);
  });

  it('o mais antigo já escalado no dia, sem função, não é movido: o adjunto fica com o mais antigo dos que a pré-escala põe, e a prévia avisa; o oficial, o expediente e o afastado não contam (decisão B, Review Focus 4)', async () => {
    // dia 17 (da Alfa): um 3º Sargento do Adm já está no Pronto A, sem função; um 2º Tenente (QOC) e um ST no expediente também estão escalados; um 1º Sargento afastado tem alocação gravada
    await criarMilitar('SOUZA', { posto: '3º SGT', equipe: null, antiguidade: 1, jornada: 'adm' });
    await criarMilitar('TENENTE', { posto: '2º TEN', equipe: null, antiguidade: 1, jornada: 'adm', quadro: 'QOC' });
    await criarMilitar('SUBTEN', { posto: 'ST', equipe: null, antiguidade: 1, jornada: 'adm' });
    await criarMilitar('PRIMEIRO', { posto: '1º SGT', equipe: null, antiguidade: 1, jornada: 'adm' });
    const expediente = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Expediente', tipo: 'ordinario', cor: '#8A94A1' });
    const doExpediente = await inserir(api.banco, 'turno', { servico_id: expediente, letra: 'A', inicio: '08:00', fim: '16:00' });
    await inserir(api.banco, 'alocacao', { militar_id: militar.SOUZA, escala_id: escala, servico_id: pronto, turno_id: turnoA, data: dia(17), origem: 'manual' });
    await inserir(api.banco, 'alocacao', { militar_id: militar.TENENTE, escala_id: escala, servico_id: pronto, turno_id: turnoB, data: dia(17), origem: 'manual' });
    await inserir(api.banco, 'alocacao', { militar_id: militar.SUBTEN, escala_id: null, unidade_id: api.ids.secao, servico_id: expediente, turno_id: doExpediente, data: dia(17), origem: 'pre_escala' });
    await inserir(api.banco, 'alocacao', { militar_id: militar.PRIMEIRO, escala_id: escala, servico_id: pronto, turno_id: turnoB, data: dia(17), origem: 'manual' });
    const tipo = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'Férias'")).rows[0]!.id;
    await inserir(api.banco, 'afastamento', { militar_id: militar.PRIMEIRO, tipo_afastamento_id: tipo, inicio: dia(17), fim: dia(17) });
    const { novas, previa } = await planejar();
    expect(adjuntoNo(novas, dia(17), turnoA)).toEqual([{ nome: 'LIMA', guarnicaoId: gd }]);
    expect(novas.some((x) => x.militarId === militar.SOUZA && x.servicoId === pronto)).toBe(false);
    expect(previa.avisos.filter((a) => a.includes('já escalado'))).toEqual(['3º SGT SOUZA, já escalado, é mais antigo que o graduado de dia (CB LIMA).']);
  });

  it('cada turno é comparado com o adjunto dele; quem é adjunto no dia (lançado à mão ou não) nunca é o "mais antigo"; o mesmo militar sai uma vez por dia (ponto 1 da revisão)', async () => {
    await criarMilitar('VELHO', { posto: 'ST', equipe: null, antiguidade: 1, jornada: 'adm' });
    await criarMilitar('MOURA', { posto: '2º SGT', equipe: null, antiguidade: 1, jornada: 'adm' });
    // dia 21: o ST VELHO é o graduado de dia do turno A, lançado à mão; o 2º SGT MOURA está no turno A, à mão, sem função; o B fica com o CB LIMA
    await inserir(api.banco, 'alocacao', { militar_id: militar.VELHO, escala_id: escala, servico_id: pronto, turno_id: turnoA, data: dia(21), origem: 'manual', guarnicao_id: gd, funcao_id: graduado });
    await inserir(api.banco, 'alocacao', { militar_id: militar.MOURA, escala_id: escala, servico_id: pronto, turno_id: turnoA, data: dia(21), origem: 'manual' });
    // dia 25: o CB LIMA está no turno A, à mão, sem função (o A fica com o SD ROCHA e o B com o LIMA); o 2º SGT MOURA está no turno B, à mão, sem função
    await inserir(api.banco, 'alocacao', { militar_id: militar.LIMA, escala_id: escala, servico_id: pronto, turno_id: turnoA, data: dia(25), origem: 'manual' });
    await inserir(api.banco, 'alocacao', { militar_id: militar.MOURA, escala_id: escala, servico_id: pronto, turno_id: turnoB, data: dia(25), origem: 'manual' });
    const { novas, previa } = await planejar();
    expect(adjuntoNo(novas, dia(21), turnoA)).toEqual([]);
    expect(adjuntoNo(novas, dia(21), turnoB)).toEqual([{ nome: 'LIMA', guarnicaoId: gd }]);
    expect(adjuntoNo(novas, dia(25), turnoA)).toEqual([{ nome: 'ROCHA', guarnicaoId: gd }]);
    expect(adjuntoNo(novas, dia(25), turnoB)).toEqual([{ nome: 'LIMA', guarnicaoId: gd }]);
    const sobre = (nome: string) => previa.avisos.filter((a) => a.startsWith(nome));
    // o VELHO é o adjunto do turno A no dia 21; o LIMA é o do B no dia 25: nenhum dos dois é chamado de "mais antigo"
    expect(sobre('ST VELHO')).toEqual([]);
    expect(sobre('CB LIMA')).toEqual([]);
    // o MOURA é mais antigo que os dois adjuntos do dia 25, e sai uma vez por dia: no 21 contra o do B (o A já tinha o VELHO), no 25 contra o do A
    expect(sobre('2º SGT MOURA')).toEqual([
      '2º SGT MOURA, já escalado, é mais antigo que o graduado de dia (CB LIMA).',
      '2º SGT MOURA, já escalado, é mais antigo que o graduado de dia (SD ROCHA).',
    ]);
  });

  it('gerar duas vezes: a segunda não põe um segundo adjunto nem move o primeiro (Review Focus 2)', async () => {
    const gerar = () => api.pedir('escalante', 'POST', `/api/escalas/${escala}/mes/${mes}/pre-escala`, { equipeDia1Id: equipe.Alfa });
    const doAdjunto = async () =>
      (await api.banco.query<{ militar_id: string; data: string; turno_id: string }>("select militar_id, to_char(data, 'YYYY-MM-DD') as data, turno_id from alocacao where funcao_id = $1 and escala_id = $2 order by data, turno_id, militar_id", [graduado, escala])).rows;
    expect((await gerar()).status).toBe(201);
    const depoisDaPrimeira = await doAdjunto();
    expect(depoisDaPrimeira.filter((x) => x.data === dia(1)).map((x) => nomeDe(x.militar_id))).toEqual(['LIMA', 'LIMA']);
    expect((await gerar()).status).toBe(201);
    expect(await doAdjunto()).toEqual(depoisDaPrimeira);
  });

  it('o adjunto removido pelo escalante não volta, e a vaga vai ao próximo da equipe que a pré-escala já tinha posto no turno: gerar, remover, gerar de novo (Review Focus 3)', async () => {
    const gerar = () => api.pedir('escalante', 'POST', `/api/escalas/${escala}/mes/${mes}/pre-escala`, { equipeDia1Id: equipe.Alfa });
    const doDia9 = async (turnoId: string) =>
      (await api.banco.query<{ id: string; militar_id: string; guarnicao_id: string | null; funcao_id: string | null; origem: string }>(
        'select id, militar_id, guarnicao_id, funcao_id, origem from alocacao where escala_id = $1 and data = $2::date and turno_id = $3 order by militar_id', [escala, dia(9), turnoId],
      )).rows;
    const lima = (await doDia9(turnoA)).find((x) => x.militar_id === militar.LIMA)!;
    expect(lima).toMatchObject({ guarnicao_id: gd, funcao_id: graduado });
    expect((await api.pedir('escalante', 'DELETE', `/api/alocacoes/${lima.id}`)).status).toBe(200);
    expect((await gerar()).status).toBe(201);
    const depois = await doDia9(turnoA);
    expect(depois.some((x) => x.militar_id === militar.LIMA)).toBe(false);
    // o SD ROCHA (o mais antigo dos que ficaram) já estava no turno, posto pela pré-escala: a alocação dele recebe a guarnição e a função
    expect(depois.filter((x) => x.funcao_id === graduado).map((x) => [nomeDe(x.militar_id), x.guarnicao_id, x.origem])).toEqual([['ROCHA', gd, 'pre_escala']]);
    expect((await doDia9(turnoB)).filter((x) => x.funcao_id === graduado).map((x) => nomeDe(x.militar_id))).toEqual(['LIMA']);
  });

  it('o mês já gerado antes desta entrega: gerar de novo põe o mais antigo na vaga, na alocação que ele já tinha (sem alocação nova)', async () => {
    // o dia 1 do mês seguinte já tem o Pronto da Alfa, posto pela pré-escala de antes, sem guarnição nem função
    const d1 = `${mes2}-01`;
    for (const nome of ['LIMA', 'ROCHA', 'DIAS']) {
      for (const turno of [turnoA, turnoB]) await inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala, servico_id: pronto, turno_id: turno, data: d1, origem: 'pre_escala' });
    }
    const { previa } = await planejarPreEscala(api.banco, escala, mes2, equipe.Alfa!, api.ids.secao);
    expect(previa.adjuntos).toBeGreaterThanOrEqual(1);
    expect((await api.pedir('escalante', 'POST', `/api/escalas/${escala}/mes/${mes2}/pre-escala`, { equipeDia1Id: equipe.Alfa })).status).toBe(201);
    const doLima = (await api.banco.query<{ turno_id: string; guarnicao_id: string | null; funcao_id: string | null }>('select turno_id, guarnicao_id, funcao_id from alocacao where militar_id = $1 and data = $2::date order by turno_id', [militar.LIMA, d1])).rows;
    expect(doLima).toHaveLength(2);
    expect(doLima.every((x) => x.guarnicao_id === gd && x.funcao_id === graduado)).toBe(true);
    expect((await api.banco.query('select 1 from alocacao where data = $1::date and funcao_id = $2 and militar_id <> $3', [d1, graduado, militar.LIMA])).rows).toHaveLength(0);
  });
});
