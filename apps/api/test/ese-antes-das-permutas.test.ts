import type { ConferenciaDoEse, ExportacaoDoEse, ItemDoEse, LinhaDoEse } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import type { Banco } from '../src/banco/banco.ts';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { entrarComo, montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';
import { militarDeTeste, montarPermuta, type BaseDaPermuta, type OpcoesDaPermuta } from './cenario-da-permuta.ts';

// 6.321, Tarefa 3: a exportação para o ESE leva a alocação de antes das permutas autorizadas, completa ou de diferença. A montagem é a de `ese-exportacao.test.ts`: a OME, o ponto-base, o catálogo e
// as marcas. Cenário fictício (D7): ALFA e BRAVO trocaram o dia 3 pelo dia 10 numa permuta autorizada.
let api: ApiDeTeste;
let base: BaseDaPermuta;
let consultasFeitas: string[] = [];
const mes = somarDias(hojeRecife(), 40).slice(0, 7);
const matricula = (m: { matricula: string }) => m.matricula.replace('-', '');
const chave = (l: LinhaDoEse) => `${l.dia.slice(8, 10)} ${l.matricula} ${l.funcao}`;
const raiz = '/api/escalas';

const itens = async (): Promise<ItemDoEse[]> => (await api.pedir('admin', 'GET', '/api/ese/itens')).json();
const item = async (tipo: string, nome: string, pai?: string) => (await itens()).find((i) => i.tipo === tipo && i.nome === nome && (pai === undefined || i.paiId === pai))!;
const funcaoDoEse = async (nome: string) => item('funcao', nome, (await item('lancamento', 'UNIDADE TÁTICA DE INCÊNDIO', (await item('grupo', 'INCÊNDIO')).id)).id);
const marcar = (caminho: string, corpo: unknown) => api.pedir('admin', 'PUT', caminho, corpo);

/** Uma escala nova da seção com o serviço, já em prévia (a exportação não sai de rascunho). */
async function novaEscala(nome: string): Promise<string> {
  const r = await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome });
  expect(r.status).toBe(201);
  const id = ((await r.json()) as { id: string }).id;
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [id, base.servico]);
  expect((await api.pedir('escalante', 'POST', `/api/escalas/${id}/mes/${mes}/previa`)).status).toBe(200);
  return id;
}
const permutar = async (nome: string, o: OpcoesDaPermuta = {}) => {
  const escala = await novaEscala(nome);
  return { escala, ...(await montarPermuta(api, base, escala, o)) };
};
const conferencia = async (escala: string, tipo: string) => api.pedir('escalante', 'GET', `${raiz}/${escala}/mes/${mes}/ese/conferencia?tipo=${tipo}`);
const exportar = (escala: string, tipo: string) => api.pedir('escalante', 'POST', `${raiz}/${escala}/mes/${mes}/ese/exportacoes`, { tipo, de: null, ate: null });

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => {
    // conta as consultas de cada pedido: a troca de antes das permutas não pode ser uma consulta por alocação (o tráfego do banco importa)
    const contando: Banco = { ...banco, query: ((sql: string, params?: unknown[]) => { consultasFeitas.push(sql); return banco.query(sql, params); }) as Banco['query'], transacao: (fn) => banco.transacao((tx) => fn({ ...tx, query: ((sql: string, params?: unknown[]) => { consultasFeitas.push(sql); return tx.query(sql, params); }) as typeof tx.query })) };
    return criarApp({ banco: contando, auth, limiteDeBuscas: Infinity });
  });
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Motorista' });
  const combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  const servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto de teste', tipo: 'ordinario', cor: '#2F8F5B' });
  const turno = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '20:00' });
  const composicao = [motorista, combatente].map((funcaoId) => ({ funcaoId, minimo: 1, maximo: 3, cnhExigida: null }));
  const guarnicao = ((await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/guarnicoes`, { nome: 'Auto Bomba teste', vigencia: mes, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao } })).json()) as { id: string }).id;
  base = { secao: api.ids.secao, mes, servico, turno, guarnicao, combatente, motorista, posto };

  // as equivalências: tudo marcado
  const ome = await item('ome', '2º GB - 2º GRUPAMENTO DE BOMBEIROS');
  const pontoBase = await item('ponto_base', '1ªSB / CARUARU');
  expect((await marcar(`/api/unidades/${api.ids.gb}/ese`, { omeId: ome.id })).status).toBe(200);
  expect((await marcar(`/api/unidades/${api.ids.secao}/ese`, { pontoBaseId: pontoBase.id })).status).toBe(200);
  expect((await marcar(`/api/servicos/${servico}/ese`, { itemId: (await item('categoria', 'PRONTO')).id })).status).toBe(200);
  expect((await marcar(`/api/turnos/${turno}/ese`, { itemId: (await item('turno', '1º TURNO - 08:00 às 20:00')).id })).status).toBe(200);
  const ut = await item('lancamento', 'UNIDADE TÁTICA DE INCÊNDIO', (await item('grupo', 'INCÊNDIO')).id);
  expect((await marcar(`/api/guarnicoes/${guarnicao}/ese/normal?unidade=${api.ids.secao}`, { lancamentoId: ut.id })).status).toBe(200);
  const marcas = [[motorista, 'MOTORISTA'], [combatente, 'COMBATENTE']] as const;
  const doEse = await Promise.all(marcas.map(async ([funcaoId, nome]) => ({ funcaoId, eseFuncaoId: (await funcaoDoEse(nome)).id })));
  expect((await marcar(`/api/guarnicoes/${guarnicao}/ese/normal/funcoes?unidade=${api.ids.secao}`, { itens: doEse.map((d) => ({ ...d, acumuladas: [] })) })).status).toBe(200);
  await entrarComo(api, { matricula: '107399-9', nome: 'LEITORESE' });
}, 600000);
afterAll(async () => {
  await api.fechar();
});

describe('a exportação para o ESE com a alocação de antes das permutas (6.321)', () => {
  it('a exportação completa leva a matrícula original de cada dia', async () => {
    const { escala, alfa, bravo } = await permutar('ESE completa');
    const r = await exportar(escala, 'completa');
    expect(r.status).toBe(201);
    const x: ExportacaoDoEse = await r.json();
    // o dia 3 era do ALFA, e o dia 10, do BRAVO: a permuta não vai ao ESE, só o que já estava lançado
    expect(x.incluir.map(chave).sort()).toEqual([`03 ${matricula(alfa)} COMBATENTE`, `10 ${matricula(bravo)} COMBATENTE`].sort());
    expect(x.tirar).toEqual([]);
    expect(x.script).toContain(matricula(alfa));
    expect(x.script).toContain(matricula(bravo));
  });

  it('a diferença sobre uma exportação feita antes da permuta dá "Nada mudou"', async () => {
    // a permuta já está autorizada, mas as alocações ainda são as de antes: a primeira exportação é a de antes da permuta
    const { escala, alfa, bravo, a3, a10 } = await permutar('ESE diferença depois da permuta', { aplicada: false });
    expect((await exportar(escala, 'completa')).status).toBe(201);
    // a autorização muda os donos das alocações
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [a3, bravo.id]);
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [a10, alfa.id]);
    const c: ConferenciaDoEse = await (await conferencia(escala, 'diferenca')).json();
    expect(c).toMatchObject({ tipo: 'diferenca', incluir: 0, tirar: 0 });
    const r = await exportar(escala, 'diferenca');
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Nada mudou desde a última exportação.');
  });

  it('uma mudança do gestor depois da permuta vai ao ESE: inclui quem ele pôs e tira o original', async () => {
    const charlie = await militarDeTeste(api, base, 'CHARLIE');
    const { escala, alfa, a3 } = await permutar('ESE mudança do gestor');
    expect((await exportar(escala, 'completa')).status).toBe(201);
    // o gestor tirou o BRAVO (que entrou na permuta) do dia 3 e pôs o CHARLIE
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [a3, charlie.id]);
    const c: ConferenciaDoEse = await (await conferencia(escala, 'diferenca')).json();
    expect(c).toMatchObject({ tipo: 'diferenca', incluir: 1, tirar: 1 });
    const r: ExportacaoDoEse = await (await exportar(escala, 'diferenca')).json();
    expect(r.incluir.map(chave)).toEqual([`03 ${matricula(charlie)} COMBATENTE`]);
    expect(r.tirar.map(chave)).toEqual([`03 ${matricula(alfa)} COMBATENTE`]);
  });

  it('a permuta de funções diferentes vai com a função original', async () => {
    const { escala, alfa, bravo } = await permutar('ESE funções diferentes', { funcaoDoPrimeiro: base.motorista, bravoSemFuncao: true });
    const x: ExportacaoDoEse = await (await exportar(escala, 'completa')).json();
    // o ALFA era Motorista no dia 3; o BRAVO entrou sem função (e sem guarnição, então não iria ao ESE)
    expect(x.incluir.map(chave).sort()).toEqual([`03 ${matricula(alfa)} MOTORISTA`, `10 ${matricula(bravo)} COMBATENTE`].sort());
  });

  it('a permuta pendente ou desfeita não muda o que vai ao ESE', async () => {
    for (const situacao of ['aguardando_aprovacao', 'desfeita'] as const) {
      const { escala, alfa, bravo } = await permutar(`ESE ${situacao}`, { situacao, aplicada: false });
      const x: ExportacaoDoEse = await (await exportar(escala, 'completa')).json();
      expect(x.incluir.map(chave).sort(), situacao).toEqual([`03 ${matricula(alfa)} COMBATENTE`, `10 ${matricula(bravo)} COMBATENTE`].sort());
    }
  });

  it('a troca é uma consulta só, com 2 ou com 40 alocações', async () => {
    const pequena = await permutar('ESE tráfego com 2');
    const grande = await novaEscala('ESE tráfego com 40');
    for (let i = 1; i <= 20; i++) await montarPermuta(api, base, grande, { dias: [i, i] });
    for (const escala of [pequena.escala, grande]) {
      consultasFeitas = [];
      expect((await conferencia(escala, 'completa')).status).toBe(200);
      expect(consultasFeitas.filter((s) => /from permuta_item/.test(s))).toHaveLength(1);
    }
  });
});
