import type { GradeDoMes, PainelDoDia, Permuta } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { avaliarCandidatos, motivoDeFora } from '../src/escala/elegibilidade.ts';
import { mapaDoLote } from '../src/escala/lote.ts';
import { planejarPreEscala } from '../src/escala/pre-escala.ts';
import { montarPainelDoDia } from '../src/grade/dia.ts';
import { equipePadrao, inserir, situacaoDoMilitar, soAlfaNoCiclo } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.129: RN-03 nos dois sentidos. O militar do Adm não tira o Pronto (só o Saldo é dele), em qualquer dia e em qualquer turno do Pronto, e em todo caminho que escala:
// a escolha do militar, o painel do dia, a gravação, a troca, a permuta, o mapa do lote e a pré-escala. Cenário fictício (D7), dezembro de 2026 (dia 5 = sábado, 6 = domingo, 7 = segunda):
// escala Ordinário com Pronto (A 08–20, B 20–08) e Saldo (A 08–20), a guarnição ABT nas duas faixas e a equipe Alfa do Pronto.
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

const MOTIVO = 'Este serviço é só para militar do Pronto.';
let api: ApiDeTeste;
let escala: string;
let abt: string;
let combatente: string;
let alfa: string;
const servico: Record<string, { id: string; a: string; b?: string }> = {};
const militar: Record<string, string> = {};
const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;
const FAIXA = { A: { inicio: '08:00', fim: '20:00' }, B: { inicio: '20:00', fim: '08:00' } };

const servicoComTurnos = async (nome: string, turnos: [string, string, string][]) => {
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo: 'ordinario', cor: '#2F8F5B' });
  const ids: Record<string, string> = {};
  for (const [letra, inicio, fim] of turnos) ids[letra.toLowerCase()] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
  servico[nome] = { id, a: ids.a!, b: ids.b };
};
const alocar = (nome: string, servicoNome: string, letra: 'a' | 'b', data: string, vaga = false, origem = 'manual') =>
  inserir(api.banco, 'alocacao', {
    militar_id: militar[nome], escala_id: escala, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]![letra]!, data,
    guarnicao_id: vaga ? abt : null, funcao_id: vaga ? combatente : null, origem,
  });
const vaga = (data: string, faixa: { inicio: string; fim: string }) => ({ escalaId: escala, unidadeId: api.ids.secao, data, ...faixa, guarnicaoId: null, funcaoId: null });
const motivo = (nome: string, data: string, servicoNome: string, letra: 'a' | 'b') =>
  motivoDeFora(api.banco, { ...vaga(data, letra === 'a' ? FAIXA.A : FAIXA.B), militarId: militar[nome]!, turnoId: servico[servicoNome]![letra]! });
const escalar = (nome: string, data: string, servicoNome: string, letra: 'a' | 'b') =>
  api.pedir('escalante', 'POST', `/api/escalas/${escala}/alocacoes`, { militarId: militar[nome], data, turnoId: servico[servicoNome]![letra], guarnicaoId: null, funcaoId: null });
const erro = async (r: Response) => ((await r.json()) as { erro: string }).erro;
const qtde = async (nome: string, data: string) => Number((await api.banco.query<{ n: string }>('select count(*) as n from alocacao where militar_id = $1 and data = $2::date', [militar[nome], data])).rows[0]!.n);
const donoDe = async (id: string) => (await api.banco.query<{ militar_id: string }>('select militar_id from alocacao where id = $1', [id])).rows[0]!.militar_id;

beforeAll(async () => {
  api = await montarApi();
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  await servicoComTurnos('Pronto', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
  await servicoComTurnos('Saldo', [['A', '08:00', '20:00']]);
  const g = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome: 'ABT', vigencia: MES,
    versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: combatente, minimo: 1, maximo: 3, cnhExigida: null }] },
  });
  abt = (await g.json()).id;
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico.Pronto!.id, servico.Saldo!.id] })).status).toBe(200);
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/${MES}`, { itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }, { guarnicaoId: abt, inicio: '20:00', fim: '08:00' }] })).status).toBe(200);
  // o Pronto deste cenário é montado à mão numa equipe só: as outras posições do ciclo não têm ninguém
  await soAlfaNoCiclo(api.banco);
  alfa = await equipePadrao(api.banco, 'Alfa');
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const ativa = await situacaoDoMilitar(api.banco, 'Ativa');
  let seq = 0;
  const criar = async (nome: string, periodos: { jornada: 'pronto' | 'adm'; desde: string; ate?: string }[]) => {
    seq++;
    const id = await inserir(api.banco, 'militar', { matricula: `10${String(1500 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome });
    militar[nome] = id;
    for (const p of periodos) await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, equipe_id: p.jornada === 'pronto' ? alfa : null, jornada: p.jornada, desde: p.desde, ate: p.ate ?? null, situacao_id: ativa });
  };
  for (const n of ['P1', 'P2', 'P3']) await criar(n, [{ jornada: 'pronto', desde: '2026-11-01' }]);
  for (const n of ['ADM1', 'ADM2', 'ADM3']) await criar(n, [{ jornada: 'adm', desde: '2026-11-01' }]);
  // mudou de jornada no meio do mês: Pronto até o dia 10, Adm desde o dia 11
  await criar('MUDOU', [{ jornada: 'pronto', desde: '2026-11-01', ate: dia(10) }, { jornada: 'adm', desde: dia(11) }]);
});
afterAll(async () => {
  await api.fechar();
});

describe('a escolha do militar: o Adm não é oferecido ao Pronto (Review Focus 1 e 2)', () => {
  it('sábado, domingo, dia útil sem expediente e Pronto B: o Adm é recusado com o motivo; sem código da regra', async () => {
    for (const d of [dia(5), dia(6), dia(7), dia(8)]) {
      expect(await motivo('ADM1', d, 'Pronto', 'a'), `Pronto A em ${d}`).toBe(MOTIVO);
      expect(await motivo('ADM1', d, 'Pronto', 'b'), `Pronto B em ${d}`).toBe(MOTIVO);
    }
  });

  it('o Adm no Saldo continua aceito, e o militar do Pronto no Pronto também; o do Pronto no Saldo segue recusado', async () => {
    expect(await motivo('ADM1', dia(5), 'Saldo', 'a')).toBeNull();
    expect(await motivo('ADM1', dia(8), 'Saldo', 'a')).toBeNull();
    expect(await motivo('P1', dia(5), 'Pronto', 'a')).toBeNull();
    expect(await motivo('P1', dia(5), 'Pronto', 'b')).toBeNull();
    expect(await motivo('P1', dia(5), 'Saldo', 'a')).toBe('Este serviço é só para militar do ADM.');
  });

  it('"Escolher militar" no Pronto B (só o Pronto tem essa faixa) não oferece o Adm e conta o motivo; no 08–20 o Adm só vem com o Saldo', async () => {
    const b = await avaliarCandidatos(api.banco, vaga(dia(8), FAIXA.B));
    const nomes = b.aptos.map((a) => a.nomeGuerra);
    expect(nomes).toEqual(expect.arrayContaining(['P1', 'P2', 'P3']));
    for (const adm of ['ADM1', 'ADM2', 'ADM3']) expect(nomes).not.toContain(adm);
    expect(b.fora).toContainEqual({ motivo: MOTIVO, quantidade: 3 });
    const a = await avaliarCandidatos(api.banco, vaga(dia(8), FAIXA.A));
    expect(a.aptos.find((x) => x.nomeGuerra === 'ADM1')!.servicos.map((s) => s.nome)).toEqual(['Saldo']);
    expect(a.aptos.find((x) => x.nomeGuerra === 'P1')!.servicos.map((s) => s.nome)).toEqual(['Pronto']);
  });

  it('Review Focus 3: quem mudou de jornada no meio do mês vale pela jornada do dia da vaga, como no Saldo', async () => {
    expect(await motivo('MUDOU', dia(8), 'Pronto', 'a')).toBeNull();
    expect(await motivo('MUDOU', dia(8), 'Saldo', 'a')).toBe('Este serviço é só para militar do ADM.');
    expect(await motivo('MUDOU', dia(14), 'Pronto', 'a')).toBe(MOTIVO);
    expect(await motivo('MUDOU', dia(14), 'Saldo', 'a')).toBeNull();
  });
});

describe('a gravação, o painel do dia e o mapa do lote', () => {
  it('gravar o Adm no Pronto direto pela API recusa com o motivo e não grava; o Saldo grava', async () => {
    const r = await escalar('ADM2', dia(9), 'Pronto', 'a');
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe(MOTIVO);
    const b = await escalar('ADM2', dia(9), 'Pronto', 'b');
    expect(b.status).toBe(409);
    expect(await erro(b)).toBe(MOTIVO);
    expect(await qtde('ADM2', dia(9))).toBe(0);
    expect((await escalar('ADM2', dia(9), 'Saldo', 'a')).status).toBe(201);
    expect((await escalar('P2', dia(9), 'Pronto', 'a')).status).toBe(201);
  });

  it('o painel do dia do Adm não oferece o Pronto (só o Saldo), e o do militar do Pronto oferece o Pronto', async () => {
    const servicosDoDia = async (nome: string) => {
      const p = (await montarPainelDoDia(api.banco, api.ids.secao, militar[nome]!, dia(13))) as PainelDoDia;
      return [...new Set(p.opcoes.flatMap((o) => o.servicos.map((s) => s.nome)))].sort();
    };
    expect(await servicosDoDia('ADM3')).toEqual(['Saldo']);
    expect(await servicosDoDia('P3')).toEqual(['Pronto']);
  });

  it('Review Focus 4: o mapa do lote do Pronto trava a célula do Adm com o motivo e deixa livre a do Pronto; o do Saldo, ao contrário', async () => {
    const pronto = (await mapaDoLote(api.banco, escala, MES, servico.Pronto!.a, api.ids.secao))!;
    const celula = (mapa: typeof pronto, nome: string, d: string) => mapa.celulas.find((c) => c.militarId === militar[nome] && c.data === d)!.motivo;
    for (const d of [dia(5), dia(6), dia(8), dia(15)]) expect(celula(pronto, 'ADM1', d), `Adm no Pronto A em ${d}`).toBe(MOTIVO);
    // 6.234: o Pronto só é do militar no dia da equipe dele; com o Pronto da Alfa gravado no dia 9, a Alfa trabalha nos dias 1, 5, 9, 13, 17…
    for (const d of [dia(5), dia(9), dia(13), dia(17)]) expect(celula(pronto, 'P1', d), `Pronto no Pronto A em ${d}`).toBeNull();
    expect(celula(pronto, 'P1', dia(6))).toBe('Não é o dia da equipe');
    const prontoB = (await mapaDoLote(api.banco, escala, MES, servico.Pronto!.b!, api.ids.secao))!;
    expect(celula(prontoB, 'ADM1', dia(8))).toBe(MOTIVO);
    const saldo = (await mapaDoLote(api.banco, escala, MES, servico.Saldo!.a, api.ids.secao))!;
    expect(celula(saldo, 'ADM1', dia(8))).toBeNull();
    expect(celula(saldo, 'P1', dia(8))).toBe('Este serviço é só para militar do ADM.');
    // quem mudou de jornada: o dia da célula decide
    expect(celula(pronto, 'MUDOU', dia(9))).toBeNull();
    expect(celula(pronto, 'MUDOU', dia(14))).toBe(MOTIVO);
  });
});

describe('a troca e a permuta não põem o Adm no Pronto (Review Focus 4)', () => {
  it('trocar o militar do Pronto por um Adm livre é recusado e a vaga fica com quem estava', async () => {
    const a = await alocar('P1', 'Pronto', 'a', dia(16), true);
    const r = await api.pedir('escalante', 'POST', `/api/alocacoes/${a}/trocar`, { militarId: militar.ADM1, turnoId: servico.Pronto!.a });
    expect(r.status).toBe(409);
    expect(await erro(r)).toContain(MOTIVO);
    expect(await donoDe(a)).toBe(militar.P1);
  });

  it('trocar com quem já está escalado: o Adm já lançado no Pronto B não vai para o Pronto A, e nada muda', async () => {
    // o Adm lançado no Pronto direto no banco (dado antigo): a troca leva o Adm para a vaga do outro, que é Pronto
    const doAdm = await alocar('ADM1', 'Pronto', 'b', dia(17));
    const doPronto = await alocar('P2', 'Pronto', 'a', dia(17));
    const r = await api.pedir('escalante', 'POST', `/api/alocacoes/${doPronto}/trocar`, { comAlocacaoId: doAdm });
    expect(r.status).toBe(409);
    expect(await erro(r)).toContain(MOTIVO);
    expect(await donoDe(doAdm)).toBe(militar.ADM1);
    expect(await donoDe(doPronto)).toBe(militar.P2);
  });

  it('a permuta que poria o Adm no Pronto é recusada ao registrar, e nada muda', async () => {
    const doAdm = await alocar('ADM2', 'Pronto', 'b', dia(18));
    const doPronto = await alocar('P3', 'Pronto', 'a', dia(18));
    const r = await api.pedir('gestorGb', 'POST', '/api/permutas', { alocacaoA: doPronto, alocacaoB: doAdm, motivo: 'Troca combinada entre os dois', comoGestor: 'autorizar' });
    expect(r.status).toBe(409);
    // a frase da permuta baixa a primeira letra do motivo, mas a sigla ADM fica como está
    expect(await erro(r)).toBe('Não dá para registrar: SD ADM2 não pode assumir o serviço: este serviço é só para militar do Pronto.');
    expect(await donoDe(doAdm)).toBe(militar.ADM2);
    expect(await donoDe(doPronto)).toBe(militar.P3);
    // o inverso, entre dois do Pronto, passa (a regra não atrapalha a permuta comum)
    const outro = await alocar('P1', 'Pronto', 'b', dia(18));
    const ok = await api.pedir('gestorGb', 'POST', '/api/permutas', { alocacaoA: doPronto, alocacaoB: outro, motivo: 'Troca combinada entre os dois', comoGestor: 'autorizar' });
    expect(ok.status).toBe(201);
    expect(((await ok.json()) as Permuta).situacao).toBe('autorizada');
  });
});

describe('a pré-escala nunca lança o Adm no Pronto (Review Focus 4)', () => {
  it('mesmo com a equipe do Pronto marcada na lotação do Adm, a geração do mês põe só quem é do Pronto no dia', async () => {
    // a equipe só existe na lotação do Pronto; o Adm da pista (lotação com equipe) é montado à mão
    const adm = await inserir(api.banco, 'militar', { matricula: '101599-9', posto_grad_id: (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id, nome_guerra: 'ADMEQ' });
    militar.ADMEQ = adm;
    const comEquipe = await api.banco
      .query('insert into rastreio (militar_id, unidade_id, equipe_id, jornada, desde, situacao_id) values ($1, $2, $3, $4, $5, $6)', [adm, api.ids.secao, alfa, 'adm', '2026-11-01', await situacaoDoMilitar(api.banco, 'Ativa')])
      .then(() => true, () => false);
    const { novas } = await planejarPreEscala(api.banco, escala, MES, alfa, api.ids.secao);
    const ids = new Set(novas.map((n) => n.militarId));
    for (const p of ['P1', 'P2', 'P3']) expect(ids, p).toContain(militar[p]);
    for (const a of ['ADM1', 'ADM2', 'ADM3']) expect(ids, a).not.toContain(militar[a]);
    if (comEquipe) expect(ids).not.toContain(adm);
    // quem mudou para o Adm no dia 11 sai da pré-escala dali em diante, e entra antes
    const doMudou = novas.filter((n) => n.militarId === militar.MUDOU).map((n) => n.data);
    expect(doMudou.every((d) => d <= dia(10))).toBe(true);
  });
});

describe('o Adm já lançado no Pronto fica marcado, sem apagar (Review Focus 5)', () => {
  // o que já está no banco (a pré-escala de antes da regra lançou o Adm no Pronto A e B de um domingo): a regra trava a alocação nova, não apaga a antiga
  const domingo = dia(20);
  const grade = async () => (await (await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/grade/${MES}`)).json()) as GradeDoMes;
  const linhaDe = (g: GradeDoMes, nome: string) => g.grupos.flatMap((x) => x.linhas).find((l) => l.militarId === militar[nome])!;

  it('a Grade marca o dia do Adm no Pronto (A e B) com o contorno vermelho, e o dia dele no Saldo não', async () => {
    await alocar('ADM1', 'Pronto', 'a', domingo, false, 'pre_escala');
    await alocar('ADM1', 'Pronto', 'b', domingo, false, 'pre_escala');
    await alocar('ADM1', 'Saldo', 'a', dia(22));
    const l = linhaDe(await grade(), 'ADM1');
    expect(l.choques).toContain(domingo);
    expect(l.choques).not.toContain(dia(22));
    expect(l.dias[domingo]!.map((b) => b.servico.nome).sort()).toEqual(['Pronto', 'Pronto']);
  });

  it('o militar do Pronto no Pronto não é marcado, e quem mudou de jornada só é marcado nos dias em que é do Adm', async () => {
    await alocar('P1', 'Pronto', 'a', domingo);
    await alocar('MUDOU', 'Pronto', 'a', dia(9));
    await alocar('MUDOU', 'Pronto', 'a', dia(23));
    const g = await grade();
    expect(linhaDe(g, 'P1').choques).not.toContain(domingo);
    const mudou = g.grupos.flatMap((x) => x.linhas).filter((x) => x.militarId === militar.MUDOU);
    const marcados = mudou.flatMap((x) => x.choques);
    expect(marcados).toContain(dia(23));
    expect(marcados).not.toContain(dia(9));
  });

  it('Final (Importante 1): na Grade agrupada por unidade, quem mudou de jornada tem uma linha só, e a marca vale pela jornada de cada dia', async () => {
    const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    const id = await inserir(api.banco, 'militar', { matricula: '101588-8', posto_grad_id: sd, nome_guerra: 'MISTO' });
    militar.MISTO = id;
    const ativa = await situacaoDoMilitar(api.banco, 'Ativa');
    await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, equipe_id: null, jornada: 'adm', desde: '2026-11-01', ate: dia(10), situacao_id: ativa });
    await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, equipe_id: alfa, jornada: 'pronto', desde: dia(11), situacao_id: ativa });
    await alocar('MISTO', 'Pronto', 'a', dia(8)); // do Adm no Pronto (dado antigo): marcado
    await alocar('MISTO', 'Pronto', 'a', dia(25)); // do Pronto no Pronto: certo, sem marca
    const g = (await (await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/grade/${MES}?abaixo=1`)).json()) as GradeDoMes;
    const linhas = g.grupos.flatMap((x) => x.linhas).filter((x) => x.militarId === id);
    expect(linhas).toHaveLength(1);
    expect(linhas[0]!.choques).toContain(dia(8));
    expect(linhas[0]!.choques).not.toContain(dia(25));
  });

  it('Final (Importante 2): quem saiu da unidade para o Pronto de outra não é marcado nos dias dele lá, nem na Grade nem no painel', async () => {
    const outra = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
    const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    const id = await inserir(api.banco, 'militar', { matricula: '101589-9', posto_grad_id: sd, nome_guerra: 'SAIU' });
    militar.SAIU = id;
    const ativa = await situacaoDoMilitar(api.banco, 'Ativa');
    await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, equipe_id: null, jornada: 'adm', desde: '2026-11-01', ate: dia(10), situacao_id: ativa });
    await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: outra, equipe_id: null, jornada: 'pronto', desde: dia(11), situacao_id: ativa });
    const servicoDeLa = await inserir(api.banco, 'servico', { unidade_id: outra, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B', sem_escala: true });
    const turnoDeLa = await inserir(api.banco, 'turno', { servico_id: servicoDeLa, letra: 'A', inicio: '08:00', fim: '20:00' });
    await inserir(api.banco, 'alocacao', { militar_id: id, escala_id: null, unidade_id: outra, servico_id: servicoDeLa, turno_id: turnoDeLa, data: dia(20), origem: 'manual' });
    const g = await grade();
    const linha = linhaDe(g, 'SAIU');
    expect(linha.dias[dia(20)]).toBeDefined();
    expect(linha.choques).not.toContain(dia(20));
    const p = (await montarPainelDoDia(api.banco, api.ids.secao, id, dia(20))) as PainelDoDia;
    expect(p.choques).not.toContain('Este serviço é só para militar do Pronto.');
  });

  it('o painel do dia mostra a frase da regra; nada é apagado', async () => {
    const p = (await montarPainelDoDia(api.banco, api.ids.secao, militar.ADM1!, domingo)) as PainelDoDia;
    expect(p.choques).toContain('Este serviço é só para militar do Pronto.');
    expect(p.servicos.map((s) => s.servico.nome)).toEqual(['Pronto', 'Pronto']);
    const limpo = (await montarPainelDoDia(api.banco, api.ids.secao, militar.P1!, domingo)) as PainelDoDia;
    expect(limpo.choques).toEqual([]);
    expect(await qtde('ADM1', domingo)).toBe(2);
  });

  it('fechar a escala não é bloqueado: o gestor publica o mês com o Adm no Pronto, e o Adm continua lançado', async () => {
    expect((await api.pedir('gestorGb', 'POST', `/api/escalas/${escala}/mes/${MES}/publicar`)).status).toBe(200);
    expect(await qtde('ADM1', domingo)).toBe(2);
  });
});
