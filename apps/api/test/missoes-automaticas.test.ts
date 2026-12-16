import type { MissaoAutomatica } from 'contratos';
import { diasDoMes } from 'dominio';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.102.4, Tarefa 4: as missões que o sistema junta sozinho. Cenário fictício (D7): duas escalas na 1ª SB, cada uma com uma vaga obrigatória por dia num turno; hoje é 10/03/2027.
fixarHoje('2027-03-10');
const ATUAL = '2027-03';
const PROXIMO = '2027-04';
let api: ApiDeTeste;
let sb: string;
let servico: string;
let turno: string;
let combatente: string;
const escalas: { id: string; guarnicao: string; militar: string }[] = [];

const dia = (mes: string, d: number) => `${mes}-${String(d).padStart(2, '0')}`;
/** Preenche todas as vagas do mês da escala, menos as dos dias dados. */
async function preencher(i: number, mes: string, menos: number[] = []) {
  const e = escalas[i]!;
  for (const data of diasDoMes(mes)) {
    if (menos.includes(Number(data.slice(8)))) continue;
    await inserir(api.banco, 'alocacao', { militar_id: e.militar, escala_id: e.id, servico_id: servico, turno_id: turno, data, guarnicao_id: e.guarnicao, funcao_id: combatente, origem: 'manual' });
  }
}
const automaticas = async (quem: Quem, unidade: string | null = sb) => {
  const r = await api.pedir(quem, 'GET', `/api/missoes/automaticas${unidade ? `?unidade=${unidade}` : ''}`);
  expect(r.status).toBe(200);
  return (await r.json()) as MissaoAutomatica[];
};
const doTipo = async (quem: Quem, tipo: MissaoAutomatica['tipo']) => (await automaticas(quem)).filter((m) => m.tipo === tipo);
const militarDe = async (quem: Quem) => (await api.banco.query<{ militar_id: string }>('select militar_id from usuario where id = $1', [api.usuarios[quem]])).rows[0]!.militar_id;

beforeAll(async () => {
  api = await montarApi();
  sb = api.ids.secao;
  const u = `/api/unidades/${sb}`;
  combatente = await inserir(api.banco, 'funcao', { unidade_id: sb, nome: 'Combatente' });
  const s = (await (await api.pedir('escalante', 'POST', `${u}/servicos`, { nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json()) as { id: string };
  servico = s.id;
  turno = (await (await api.pedir('escalante', 'POST', `/api/servicos/${servico}/turnos`, { letra: 'A', inicio: '08:00', fim: '20:00' })).json()).turnos[0].id;
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  for (const [i, nome] of ['Primeira', 'Segunda'].entries()) {
    const g = await (await api.pedir('escalante', 'POST', `${u}/guarnicoes`, { nome: `G ${nome}`, vigencia: ATUAL, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: combatente, minimo: 1, maximo: 1, cnhExigida: null }] } })).json();
    const e = (await (await api.pedir('escalante', 'POST', `${u}/escalas`, { nome })).json()) as { id: string };
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${e.id}/servicos`, { servicoIds: [servico] })).status).toBe(200);
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${e.id}/vinculos/${ATUAL}`, { itens: [{ guarnicaoId: g.id, inicio: '08:00', fim: '20:00' }] })).status).toBe(200);
    const militar = await inserir(api.banco, 'militar', { matricula: `10078${i}-${i}`, posto_grad_id: sd, nome_guerra: `VAGA${i}`, telefone: '81999990000' });
    escalas.push({ id: e.id, guarnicao: g.id, militar });
  }
}, 120000);
afterAll(async () => {
  await api.fechar();
});
beforeEach(async () => {
  await api.banco.exec('delete from permuta_item; delete from permuta; delete from alocacao; delete from instrucao_leitura; delete from instrucao');
  await api.banco.query('update escala set ativa = true');
  // as contas do apoio ficam na 1ª SB, com telefone
  for (const quem of ['escalante', 'gestorGb', 'semPapel'] as const) {
    const militar = await militarDe(quem);
    await api.banco.query('delete from rastreio where militar_id = $1', [militar]);
    await inserir(api.banco, 'rastreio', { militar_id: militar, unidade_id: sb, jornada: 'adm', desde: '2020-01-01' });
    await api.banco.query("update militar set telefone = '81999990000' where id = $1", [militar]);
  }
});

describe('as automáticas são só as de permuta e de instrução (6.222)', () => {
  it('escala com vagas vazias e ficha sem telefone não geram missão: a gestão só vê a permuta, e quem não tem nível, a instrução', async () => {
    // nada preenchido (todas as vagas dos dois meses vazias) e o telefone da ficha em branco
    for (const quem of ['gestorGb', 'escalante', 'semPapel'] as const) await api.banco.query('update militar set telefone = null where id = $1', [await militarDe(quem)]);
    expect(await automaticas('gestorGb')).toEqual([]);
    expect(await automaticas('escalante')).toEqual([]);
    const instrucao = await inserir(api.banco, 'instrucao', { unidade_id: sb, titulo: 'Nós e amarrações', inicio: '2027-03-01', fim: '2027-03-31', quem_ministra: 'Fulano' });
    expect((await automaticas('escalante')).map((m) => m.tipo)).toEqual(['instrucao']);
    expect(await automaticas('semPapel')).toEqual([{ tipo: 'instrucao', instrucaoId: instrucao, titulo: 'Nós e amarrações' }]);
  });
});

describe('as outras automáticas (6.102.4)', () => {
  /** Uma permuta aguardando aprovação na 1ª SB, com a escala cheia nos dois meses (as vagas não atrapalham). */
  async function permuta(numero: number) {
    for (const i of [0, 1]) for (const mes of [ATUAL, PROXIMO]) await preencher(i, mes);
    const alocacoes = (await api.banco.query<{ id: string; militar_id: string; data: string }>("select id, militar_id, to_char(data, 'YYYY-MM-DD') as data from alocacao where data = '2027-03-20' order by militar_id")).rows;
    const id = await api.banco.transacao(async (tx) => {
      const p = await inserir(tx, 'permuta', { unidade_id: sb, mes: `${ATUAL}-01`, numero, ano: 2027, motivo: 'teste', situacao: 'aguardando_aprovacao', registrada_como: 'gestor' });
      for (const [i, a] of alocacoes.entries()) await inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: a.id, militar_original_id: a.militar_id, militar_novo_id: alocacoes[1 - i]!.militar_id, data: a.data, servico_id: servico, turno_id: turno });
      return p;
    });
    return id;
  }

  it('permuta aguardando aprovação aparece só para a gestão', async () => {
    const id = await permuta(13);
    expect(await automaticas('gestorGb')).toEqual([{ tipo: 'permuta', permutaId: id, numero: 13, mes: ATUAL }]);
    expect(await automaticas('escalante')).toEqual([]);
    await api.banco.query("update permuta set situacao = 'recusada' where id = $1", [id]);
    expect(await automaticas('gestorGb')).toEqual([]);
  });

  it('instrução vigente não lida aparece, e some depois da leitura', async () => {
    for (const i of [0, 1]) for (const mes of [ATUAL, PROXIMO]) await preencher(i, mes);
    const instrucao = await inserir(api.banco, 'instrucao', { unidade_id: sb, titulo: 'Salvamento aquático', inicio: '2027-03-08', fim: '2027-03-14', quem_ministra: 'Fulano' });
    expect(await automaticas('semPapel')).toEqual([{ tipo: 'instrucao', instrucaoId: instrucao, titulo: 'Salvamento aquático' }]);
    expect((await api.pedir('semPapel', 'POST', `/api/instrucoes/${instrucao}/leitura`)).status).toBeLessThan(300);
    expect(await automaticas('semPapel')).toEqual([]);
  });

  it('militar sem nível de acesso não recebe permutas; a ordem é permutas e instruções; sem unidade só as da própria pessoa', async () => {
    await permuta(14);
    expect(await automaticas('semPapel')).toEqual([]);
    await inserir(api.banco, 'instrucao', { unidade_id: sb, titulo: 'Nós e amarrações', inicio: '2027-03-01', fim: '2027-03-31', quem_ministra: 'Fulano' });
    expect((await automaticas('gestorGb')).map((m) => m.tipo)).toEqual(['permuta', 'instrucao']);
    // sem a unidade de trabalho, ou com uma que não existe, só as da própria pessoa
    for (const unidade of [null, 'nao-e-id', '00000000-0000-4000-8000-000000000000']) expect((await automaticas('gestorGb', unidade)).map((m) => m.tipo), String(unidade)).toEqual(['instrucao']);
  });
});
