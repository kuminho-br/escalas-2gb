import type { OpcoesDeTroca } from 'contratos';
import { diaDaSemana, diasDoMes } from 'dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { MSG_NAO_CHOCA, MSG_SEM_PODER_LA } from '../src/escala/alocacoes.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { montarApi, type ApiDeTeste, quemTiraDoFixo } from './apoio-api.ts';

// 6.174.1, Tarefa 1: o "Trocar" da Grade com o Acumulando (quem já está noutra vaga do turno acumula a vaga e quem estava sai) e o Em choque (quem tem outro serviço no horário, ou o expediente, é tirado de lá e posto aqui).
// Cenário fictício (D7): a 1ª SB (o escalante), o 2º GB acima dela e a 2ª SB ao lado. Cada serviço tem um turno A: Pronto 08h–20h, JES 09h–17h e Saldo 08h–20h. A ABT (Chefe 1–1, Combatente 1–2) está na faixa 08h–20h.
let api: ApiDeTeste;
let outraSecao: string;
const atual = hojeRecife().slice(0, 7);
// cada teste usa o seu dia útil (fora de feriado), para um não mexer no outro
let uteis: string[] = [];
const dia = (n: number) => uteis[n]!;

type Cenario = { escalaId: string; servico: Record<string, string>; turno: Record<string, string> };
const unidades: Record<'secao' | 'gb' | 'outra', Cenario> = {} as never;
let escalaDois: Cenario; // outra escala da 1ª SB (só com o JES)
let abt: string;
let chefe: string;
let combatente: string;
let seq = 0;
let expedienteDoSecao: { id: string; turno: string };
const lancarExpediente = (militarId: string, data: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militarId, escala_id: null, servico_id: expedienteDoSecao.id, turno_id: expedienteDoSecao.turno, data, origem: 'pre_escala' });

async function montar(unidadeId: string, nome: string, servicosDaEscala: string[] = ['Pronto', 'JES', 'Saldo']): Promise<Cenario> {
  const servico: Record<string, string> = {};
  const turno: Record<string, string> = {};
  const defs: [string, string, string, string][] = [['Pronto', 'ordinario', '08:00', '20:00'], ['JES', 'pjes', '09:00', '17:00'], ['Saldo', 'ordinario', '08:00', '20:00']];
  for (const [n, tipo, inicio, fim] of defs) {
    const ja = (await api.banco.query<{ id: string }>('select id from servico where unidade_id = $1 and nome = $2', [unidadeId, n])).rows[0];
    let id = ja?.id;
    if (!id) {
      id = ((await (await api.pedir('admin', 'POST', `/api/unidades/${unidadeId}/servicos`, { nome: n, tipo, operacao: null, rotuloImpressao: null, cor: '#2F8F5B', ...quemTiraDoFixo(n) })).json()) as { id: string }).id;
      await api.pedir('admin', 'POST', `/api/servicos/${id}/turnos`, { letra: 'A', inicio, fim });
    }
    servico[n] = id;
    turno[n] = (await api.banco.query<{ id: string }>('select id from turno where servico_id = $1 and letra = $2', [id, 'A'])).rows[0]!.id;
  }
  const escalaId = ((await (await api.pedir('admin', 'POST', `/api/unidades/${unidadeId}/escalas`, { nome })).json()) as { id: string }).id;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escalaId}/servicos`, { servicoIds: servicosDaEscala.map((n) => servico[n]!) })).status).toBe(200);
  return { escalaId, servico, turno };
}
async function criar(nome: string, d: { unidade?: string; jornada?: 'pronto' | 'adm' } = {}): Promise<string> {
  seq++;
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const id = await inserir(api.banco, 'militar', { matricula: `10${String(7000 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, voluntario_pjes: true });
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: d.unidade ?? api.ids.secao, jornada: d.jornada ?? 'pronto', desde: `${atual}-01`, situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
  return id;
}
const alocar = (militarId: string, c: Cenario, servico: string, data: string, extra: Record<string, unknown> = {}) =>
  inserir(api.banco, 'alocacao', { militar_id: militarId, escala_id: c.escalaId, servico_id: c.servico[servico], turno_id: c.turno[servico], data, origem: 'manual', ...extra });
/** Na ABT, na função dada (a vaga). */
const naAbt = (funcao: string) => ({ guarnicao_id: abt, funcao_id: funcao });
const trocas = async (alocacaoId: string): Promise<OpcoesDeTroca> => {
  const r = await api.pedir('escalante', 'GET', `/api/alocacoes/${alocacaoId}/trocas`);
  expect(r.status).toBe(200);
  return r.json();
};
const trocar = (alocacaoId: string, corpo: unknown, quem: 'escalante' | 'semPapel' = 'escalante') => api.pedir(quem, 'POST', `/api/alocacoes/${alocacaoId}/trocar`, corpo);
const existe = async (id: string) => (await api.banco.query('select 1 from alocacao where id = $1', [id])).rows.length > 0;
const doMilitar = async (militarId: string, data: string) =>
  (await api.banco.query<{ nome: string }>('select s.nome from alocacao a join servico s on s.id = a.servico_id where a.militar_id = $1 and a.data = $2::date order by s.nome', [militarId, data])).rows.map((r) => r.nome);
const remocoes = async (militarId: string, data: string) => (await api.banco.query('select 1 from remocao where militar_id = $1 and data = $2::date', [militarId, data])).rows.length;
const acumulos = async (alocacaoId: string) => (await api.banco.query<{ guarnicao_id: string; funcao_id: string }>('select guarnicao_id, funcao_id from alocacao_acumulo where alocacao_id = $1', [alocacaoId])).rows;
const vagaDe = async (alocacaoId: string) => (await api.banco.query<{ guarnicao_id: string | null; funcao_id: string | null }>('select guarnicao_id, funcao_id from alocacao where id = $1', [alocacaoId])).rows[0];

beforeAll(async () => {
  api = await montarApi();
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  const feriados = new Set((await api.banco.query<{ d: string }>("select to_char(data, 'YYYY-MM-DD') as d from feriado")).rows.map((r) => r.d));
  uteis = diasDoMes(atual).filter((d) => d > `${atual}-02` && diaDaSemana(d) >= 1 && diaDaSemana(d) <= 5 && !feriados.has(d));
  expect(uteis.length).toBeGreaterThan(10);
  unidades.secao = await montar(api.ids.secao, 'Ordinário 1ª SB');
  const idDoExpediente = ((await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.secao}/servicos`, { nome: 'Expediente', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#8A94A1', quemTira: 'adm' })).json()) as { id: string }).id;
  expedienteDoSecao = { id: idDoExpediente, turno: (await (await api.pedir('admin', 'POST', `/api/servicos/${idDoExpediente}/turnos`, { letra: 'A', inicio: '08:00', fim: '16:00' })).json()).turnos[0].id as string };
  escalaDois = await montar(api.ids.secao, 'Extra 1ª SB', ['JES']);
  unidades.gb = await montar(api.ids.gb, 'Ordinário 2º GB');
  unidades.outra = await montar(outraSecao, 'Ordinário 2ª SB');
  chefe = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Chefe' });
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  abt = ((await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.secao}/guarnicoes`, {
    nome: 'ABT', vigencia: atual,
    versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: chefe, minimo: 1, maximo: 1, cnhExigida: null }, { funcaoId: combatente, minimo: 1, maximo: 2, cnhExigida: null }] },
  })).json()) as { id: string }).id;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${unidades.secao.escalaId}/vinculos/${atual}`, { itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }] })).status).toBe(200);
});
afterAll(async () => {
  await api.fechar();
});

describe('as opções da troca: Acumulando e Em choque', () => {
  it('trazem quem já está noutra vaga do turno (com a vaga de hoje) e quem tem outro serviço no horário (com o choque), e nenhum dos dois entra em "ficaram de fora"', async () => {
    const d = dia(0);
    const saindo = await criar('SAINDO');
    const noChefe = await criar('NOCHEFE');
    const choca = await criar('CHOCA');
    const aSaindo = await alocar(saindo, unidades.secao, 'Pronto', d, naAbt(combatente));
    await alocar(noChefe, unidades.secao, 'Pronto', d, naAbt(chefe));
    await alocar(choca, escalaDois, 'JES', d);
    const o = await trocas(aSaindo);
    expect(o.livres.acumular.map((x) => x.nomeGuerra)).toEqual(['NOCHEFE']);
    expect(o.livres.acumular[0]!.vaga).toMatch(/Chefe/);
    expect(o.livres.emChoque.map((x) => x.nomeGuerra)).toEqual(['CHOCA']);
    expect(o.livres.emChoque[0]!.servicos[0]!.choque).toMatchObject({ tipo: 'alocacao', servico: 'JES', podeResolver: true });
    // quem acumula ou está em choque não é "de fora", e o próprio militar da vaga não conta
    const motivos = o.livres.fora.map((f) => f.motivo);
    expect(motivos).not.toContain('Choque de horário');
    expect(motivos).not.toContain('Já escalado neste horário');
    expect(o.livres.aptos.map((x) => x.nomeGuerra)).not.toContain('NOCHEFE');
    expect(o.livres.aptos.map((x) => x.nomeGuerra)).not.toContain('CHOCA');
    expect(o.livres.aptos.map((x) => x.nomeGuerra)).not.toContain('SAINDO');
  });

  it('o próprio militar da alocação não aparece em Acumulando nem em Em choque', async () => {
    const d = dia(1);
    const saindo = await criar('PROPRIO');
    const aSaindo = await alocar(saindo, unidades.secao, 'Pronto', d, naAbt(combatente));
    await alocar(await criar('OUTRONOCHEFE'), unidades.secao, 'Pronto', d, naAbt(chefe));
    const o = await trocas(aSaindo);
    expect(o.livres.acumular.map((x) => x.nomeGuerra)).not.toContain('PROPRIO');
    expect(o.livres.emChoque.map((x) => x.nomeGuerra)).not.toContain('PROPRIO');
  });
});

describe('a troca em que o escolhido acumula a vaga (acumularEm)', () => {
  it('quem estava na vaga sai, com a marca de remoção; o escolhido acumula a vaga (guarnição e função) e continua na dele; a resposta traz as escalas mexidas', async () => {
    const d = dia(2);
    const saindo = await criar('SAIU');
    const noChefe = await criar('ACUMULA');
    const aSaindo = await alocar(saindo, unidades.secao, 'Pronto', d, naAbt(combatente));
    const aChefe = await alocar(noChefe, unidades.secao, 'Pronto', d, naAbt(chefe));
    const r = await trocar(aSaindo, { acumularEm: aChefe });
    expect(r.status).toBe(200);
    expect((await r.json()).escalas).toEqual([{ escalaId: unidades.secao.escalaId, mes: atual }]);
    expect(await existe(aSaindo)).toBe(false);
    expect(await remocoes(saindo, d)).toBe(1);
    expect(await acumulos(aChefe)).toEqual([{ guarnicao_id: abt, funcao_id: combatente }]);
    expect(await vagaDe(aChefe)).toEqual({ guarnicao_id: abt, funcao_id: chefe });
  });

  it('Review Focus 1: a vaga sem guarnição (o turno sem função) não tem Acumulando, e acumularEm nela é recusado (409), sem mudar nada', async () => {
    const d = dia(3);
    const saindo = await criar('SEMGUARNICAO');
    const noChefe = await criar('CHEFE3');
    const aSaindo = await alocar(saindo, unidades.secao, 'Pronto', d);
    const aChefe = await alocar(noChefe, unidades.secao, 'Pronto', d, naAbt(chefe));
    expect((await trocas(aSaindo)).livres.acumular).toEqual([]);
    const r = await trocar(aSaindo, { acumularEm: aChefe });
    expect(r.status).toBe(409);
    // a frase de hoje do `acumular` para uma vaga que não está na faixa (a sem guarnição não está em nenhuma)
    expect((await r.json()).erro).toBe('Esta guarnição não está nesta faixa neste mês.');
    expect(await existe(aSaindo)).toBe(true);
    expect(await remocoes(saindo, d)).toBe(0);
    expect(await acumulos(aChefe)).toEqual([]);
  });

  it('Review Focus 4: a alocação de quem acumularia já não existe (a corrida): 404 "Alocação não encontrada.", e quem estava na vaga continua', async () => {
    const d = dia(4);
    const saindo = await criar('CORRIDA');
    const aSaindo = await alocar(saindo, unidades.secao, 'Pronto', d, naAbt(combatente));
    const r = await trocar(aSaindo, { acumularEm: '00000000-0000-4000-8000-000000000000' });
    expect(r.status).toBe(404);
    expect((await r.json()).erro).toBe('Alocação não encontrada.');
    expect(await existe(aSaindo)).toBe(true);
    expect(await remocoes(saindo, d)).toBe(0);
  });

  it('a função completa não impede: a vaga que quem sai deixa conta como livre (Combatente 2 de 2, o escolhido acumula)', async () => {
    const d = dia(5);
    const saindo = await criar('COMPLETA');
    const outro = await criar('CHEIO');
    const noChefe = await criar('CHEFEFULL');
    const aSaindo = await alocar(saindo, unidades.secao, 'Pronto', d, naAbt(combatente));
    await alocar(outro, unidades.secao, 'Pronto', d, naAbt(combatente)); // o Combatente é 1–2: está completo
    const aChefe = await alocar(noChefe, unidades.secao, 'Pronto', d, naAbt(chefe));
    const r = await trocar(aSaindo, { acumularEm: aChefe });
    expect(r.status).toBe(200);
    expect(await acumulos(aChefe)).toEqual([{ guarnicao_id: abt, funcao_id: combatente }]);
  });

  it('o acúmulo recusado desfaz a saída: quem estava na vaga continua, sem remoção (a vaga acumulada não existe mais na faixa)', async () => {
    const d = dia(14);
    const saindo = await criar('DESFAZ');
    const noChefe = await criar('CHEFE14');
    const aSaindo = await alocar(saindo, unidades.secao, 'Pronto', d, naAbt(combatente));
    const aChefe = await alocar(noChefe, unidades.secao, 'Pronto', d, naAbt(chefe));
    // a guarnição sai da faixa neste mês: o acúmulo da vaga recusa ("Esta guarnição não está nesta faixa neste mês.")
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${unidades.secao.escalaId}/vinculos/${atual}`, { itens: [] })).status).toBe(200);
    try {
      const r = await trocar(aSaindo, { acumularEm: aChefe });
      expect(r.status).toBe(409);
      expect(await existe(aSaindo)).toBe(true);
      expect(await remocoes(saindo, d)).toBe(0);
      expect(await acumulos(aChefe)).toEqual([]);
    } finally {
      expect((await api.pedir('admin', 'PUT', `/api/escalas/${unidades.secao.escalaId}/vinculos/${atual}`, { itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }] })).status).toBe(200);
    }
  });

  // achado da revisão final: a API confere a alocação de quem acumula como a troca de lugar confere a outra (o corpo à mão, ou a tela desatualizada, não pode levar a vaga para outro dia ou horário)
  it('acumularEm com a alocação de outro dia é 409, e nada muda: a vaga continua cheia, sem remoção nem acúmulo', async () => {
    const d = dia(15);
    const saindo = await criar('DIAERRADO');
    const noChefe = await criar('CHEFEOUTRODIA');
    const aSaindo = await alocar(saindo, unidades.secao, 'Pronto', d, naAbt(combatente));
    const deOutroDia = await alocar(noChefe, unidades.secao, 'Pronto', dia(16), naAbt(chefe));
    const r = await trocar(aSaindo, { acumularEm: deOutroDia });
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('A troca é entre serviços do mesmo dia.');
    expect(await existe(aSaindo)).toBe(true);
    expect(await remocoes(saindo, d)).toBe(0);
    expect(await acumulos(deOutroDia)).toEqual([]);
  });

  it('acumularEm com a alocação de outro horário do mesmo dia é 409, e nada muda', async () => {
    const d = dia(17);
    const saindo = await criar('HORARIOERRADO');
    const noJes = await criar('NOJES');
    const aSaindo = await alocar(saindo, unidades.secao, 'Pronto', d, naAbt(combatente));
    const noutroHorario = await alocar(noJes, unidades.secao, 'JES', d, naAbt(chefe)); // o JES é 09h–17h: outra faixa
    const r = await trocar(aSaindo, { acumularEm: noutroHorario });
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Quem acumula precisa estar no mesmo horário desta vaga.');
    expect(await existe(aSaindo)).toBe(true);
    expect(await remocoes(saindo, d)).toBe(0);
    expect(await acumulos(noutroHorario)).toEqual([]);
  });

  it('acumularEm com a alocação de outra escala é 409, e nada muda', async () => {
    const d = dia(18);
    const saindo = await criar('ESCALAERRADA');
    const noutra = await criar('NOUTRAESCALA');
    const aSaindo = await alocar(saindo, unidades.secao, 'Pronto', d, naAbt(combatente));
    const deOutraEscala = await alocar(noutra, escalaDois, 'JES', d);
    const r = await trocar(aSaindo, { acumularEm: deOutraEscala });
    expect(r.status).toBe(409);
    expect(typeof (await r.json()).erro).toBe('string');
    expect(await existe(aSaindo)).toBe(true);
    expect(await remocoes(saindo, d)).toBe(0);
  });

  it('acumularEm com a própria alocação é 409 (e não erro do servidor), e a de outro serviço do mesmo militar também', async () => {
    const d = dia(19);
    const saindo = await criar('MESMOMILITAR');
    const aSaindo = await alocar(saindo, unidades.secao, 'Pronto', d, naAbt(combatente));
    const propria = await trocar(aSaindo, { acumularEm: aSaindo });
    expect(propria.status).toBe(409);
    expect((await propria.json()).erro).toBe('Escolha o serviço de outro militar para trocar.');
    const outroDele = await alocar(saindo, unidades.secao, 'JES', d);
    const doMesmo = await trocar(aSaindo, { acumularEm: outroDele });
    expect(doMesmo.status).toBe(409);
    expect(await existe(aSaindo)).toBe(true);
    expect(await remocoes(saindo, d)).toBe(0);
  });

  it('sem papel é 403, e nada muda', async () => {
    const d = dia(6);
    const saindo = await criar('SEMPAPEL');
    const aSaindo = await alocar(saindo, unidades.secao, 'Pronto', d, naAbt(combatente));
    const aChefe = await alocar(await criar('CHEFE6'), unidades.secao, 'Pronto', d, naAbt(chefe));
    expect((await trocar(aSaindo, { acumularEm: aChefe }, 'semPapel')).status).toBe(403);
    expect(await existe(aSaindo)).toBe(true);
  });
});

describe('a troca em que o escolhido é tirado de lá (resolverChoque)', () => {
  it('quem estava na vaga sai; o escolhido sai do serviço de lá (remoção devolvível) e entra aqui, no turno escolhido e na mesma vaga', async () => {
    const d = dia(7);
    const saindo = await criar('SAIUCHOQUE');
    const choca = await criar('TIRADODELA');
    const aSaindo = await alocar(saindo, unidades.secao, 'Pronto', d, naAbt(combatente));
    const jes = await alocar(choca, escalaDois, 'JES', d);
    const r = await trocar(aSaindo, { militarId: choca, turnoId: unidades.secao.turno.Pronto, resolverChoque: { alocacaoId: jes } });
    expect(r.status).toBe(200);
    expect(await existe(aSaindo)).toBe(false);
    expect(await existe(jes)).toBe(false);
    expect(await doMilitar(choca, d)).toEqual(['Pronto']);
    const entrou = (await api.banco.query<{ guarnicao_id: string; funcao_id: string }>('select guarnicao_id, funcao_id from alocacao where militar_id = $1 and data = $2::date', [choca, d])).rows[0]!;
    expect(entrou).toEqual({ guarnicao_id: abt, funcao_id: combatente });
    expect(await remocoes(saindo, d)).toBe(1);
    const dele = (await api.banco.query<{ devolvivel: boolean }>('select devolvivel from remocao where militar_id = $1 and data = $2::date', [choca, d])).rows;
    expect(dele).toEqual([{ devolvivel: true }]);
  });

  it('Review Focus 2: o serviço de lá numa escala de fora do poder de quem pede: 403 com a frase fixa, e nada muda; na lista, a placa vem sem o botão', async () => {
    const d = dia(8);
    const saindo = await criar('SEMPODER');
    const x = await criar('DECIMA');
    const aSaindo = await alocar(saindo, unidades.secao, 'Pronto', d, naAbt(combatente));
    const emCima = await alocar(x, unidades.gb, 'JES', d);
    expect((await trocas(aSaindo)).livres.emChoque.find((c) => c.nomeGuerra === 'DECIMA')!.servicos[0]!.choque).toMatchObject({ tipo: 'alocacao', podeResolver: false });
    const r = await trocar(aSaindo, { militarId: x, turnoId: unidades.secao.turno.Pronto, resolverChoque: { alocacaoId: emCima } });
    expect(r.status).toBe(403);
    expect((await r.json()).erro).toBe(MSG_SEM_PODER_LA);
    expect(await existe(aSaindo)).toBe(true);
    expect(await existe(emCima)).toBe(true);
    expect(await remocoes(saindo, d)).toBe(0);
    expect(await remocoes(x, d)).toBe(0);
    expect(await doMilitar(x, d)).toEqual(['JES']);
  });

  it('Review Focus 3: o Adm de expediente numa vaga de Saldo: "Tirar e trocar" tira do expediente e põe na vaga', async () => {
    const d = dia(9);
    const saindo = await criar('ADMSAIU', { jornada: 'adm' });
    const adm = await criar('ADMEXPEDIENTE', { jornada: 'adm' });
    const aSaindo = await alocar(saindo, unidades.secao, 'Saldo', d);
    const lancado = await lancarExpediente(adm, d);
    const c = (await trocas(aSaindo)).livres.emChoque.find((e) => e.nomeGuerra === 'ADMEXPEDIENTE')!;
    expect(c.servicos.map((s) => [s.nome, s.choque.tipo, s.choque.podeResolver])).toEqual([['Saldo', 'expediente', true]]);
    const r = await trocar(aSaindo, { militarId: adm, turnoId: unidades.secao.turno.Saldo, resolverChoque: { expediente: true } });
    expect(r.status).toBe(200);
    expect(await existe(aSaindo)).toBe(false);
    expect(await existe(lancado)).toBe(false);
    expect(await doMilitar(adm, d)).toEqual(['Saldo']);
    expect(await remocoes(saindo, d)).toBe(1);
  });

  it('o serviço de lá que não choca de verdade é 409 "Este serviço não choca com esta vaga.", e quem estava na vaga continua', async () => {
    const d = dia(10);
    const saindo = await criar('NAOCHOCA');
    const x = await criar('OUTRODIA');
    const aSaindo = await alocar(saindo, unidades.secao, 'Pronto', d, naAbt(combatente));
    const deOutroDia = await alocar(x, escalaDois, 'JES', dia(11));
    const r = await trocar(aSaindo, { militarId: x, turnoId: unidades.secao.turno.Pronto, resolverChoque: { alocacaoId: deOutroDia } });
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(MSG_NAO_CHOCA);
    expect(await existe(aSaindo)).toBe(true);
    expect(await existe(deOutroDia)).toBe(true);
    expect(await remocoes(saindo, d)).toBe(0);
  });

  it('o turno escolhido precisa ser da faixa da vaga: 409, e nada muda', async () => {
    const d = dia(12);
    const saindo = await criar('TURNOERRADO');
    const x = await criar('TURNOX');
    const aSaindo = await alocar(saindo, unidades.secao, 'Pronto', d, naAbt(combatente));
    const jes = await alocar(x, escalaDois, 'JES', d);
    const r = await trocar(aSaindo, { militarId: x, turnoId: unidades.secao.turno.JES, resolverChoque: { alocacaoId: jes } });
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Este turno não é da faixa desta vaga.');
    expect(await existe(aSaindo)).toBe(true);
    expect(await existe(jes)).toBe(true);
  });

  it('a troca por um militar livre, sem resolverChoque, segue como antes (a forma curta não é confundida com a nova)', async () => {
    const d = dia(13);
    const saindo = await criar('LIVRESAIU');
    const livre = await criar('LIVREENTRA');
    const aSaindo = await alocar(saindo, unidades.secao, 'Pronto', d, naAbt(combatente));
    const r = await trocar(aSaindo, { militarId: livre, turnoId: unidades.secao.turno.Pronto });
    expect(r.status).toBe(200);
    expect(await doMilitar(livre, d)).toEqual(['Pronto']);
    expect(await remocoes(saindo, d)).toBe(1);
  });
});
