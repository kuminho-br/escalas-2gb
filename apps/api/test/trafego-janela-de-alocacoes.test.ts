import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Consulta } from '../src/banco/banco.ts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import * as horarios from '../src/escala/horarios.ts';
import { montarPainelDoDia } from '../src/grade/dia.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.215: a janela de alocações do militar (o dia anterior ao seguinte, em todas as unidades) vai ao banco uma vez por pedido. Cenário fictício: o Pronto B (20–08) do último dia de dezembro passa da
// meia-noite para janeiro, e o painel de 31/12 e o de 01/01 enxergam o mesmo turno. O gabarito `trafego-janela-de-alocacoes.gabarito.json` é a resposta gravada antes das mudanças da 6.215; mude só se a resposta mudar de propósito, e então diga no commit por quê. (Para regravar: GRAVAR_GABARITO=1.)
fixarHoje();

let api: ApiDeTeste;
let outraSecao: string;
const militar: Record<string, string> = {};
const ULTIMO = '2026-12-31';
const PRIMEIRO = '2027-01-01';
const ARQUIVO_GABARITO = new URL('./trafego-janela-de-alocacoes.gabarito.json', import.meta.url);

/** Roda o pedido com o medidor e conta as leituras da janela de alocações. */
async function medir<T>(fn: (c: Consulta) => Promise<T>): Promise<{ resultado: T; janela: number }> {
  let janela = 0;
  const c: Consulta = {
    query: (sql: string, params?: unknown[]) => {
      if (/a\.militar_id = any\(\$1::uuid\[\]\) and a\.data between/.test(sql)) janela++;
      return api.banco.query(sql, params) as never;
    },
    exec: (sql: string) => api.banco.exec(sql),
  };
  const { resultado } = await noPedido(() => fn(c));
  return { resultado, janela };
}

/** A resposta com os uuid trocados por #1, #2… na ordem em que aparecem. */
function normalizar(valor: unknown): unknown {
  const ids = new Map<string, string>();
  const texto = JSON.stringify(valor).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, (id) => {
    if (!ids.has(id)) ids.set(id, `#${ids.size + 1}`);
    return ids.get(id)!;
  });
  return JSON.parse(texto);
}
const guardar = (chave: string, resposta: unknown) => {
  if (process.env.GRAVAR_GABARITO) writeFileSync(ARQUIVO_GABARITO, `${JSON.stringify({ ...(existsSync(ARQUIVO_GABARITO) ? JSON.parse(readFileSync(ARQUIVO_GABARITO, 'utf8')) : {}), [chave]: resposta }, null, 1)}\n`);
  else expect(resposta).toEqual(JSON.parse(readFileSync(ARQUIVO_GABARITO, 'utf8'))[chave]);
};

beforeAll(async () => {
  api = await montarApi();
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  const motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  const auxiliar = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Auxiliar' });
  const sid = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  const a = await inserir(api.banco, 'turno', { servico_id: sid, letra: 'A', inicio: '08:00', fim: '20:00' });
  const b = await inserir(api.banco, 'turno', { servico_id: sid, letra: 'B', inicio: '20:00', fim: '08:00' });
  const outro = await inserir(api.banco, 'servico', { unidade_id: outraSecao, nome: 'Expediente', tipo: 'ordinario', cor: '#C0392B' });
  const outroA = await inserir(api.banco, 'turno', { servico_id: outro, letra: 'A', inicio: '08:00', fim: '16:00' });
  const guarnicoes: string[] = [];
  for (const nome of ['ABT', 'ACO']) {
    const g = await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/guarnicoes`, {
      nome, vigencia: '2026-12',
      versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: null }, { funcaoId: auxiliar, minimo: 1, maximo: 2, cnhExigida: null }] },
    });
    guarnicoes.push((await g.json()).id);
  }
  const escala = (await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [sid] })).status).toBe(200);
  const itens = guarnicoes.flatMap((guarnicaoId) => [{ guarnicaoId, inicio: '08:00', fim: '20:00' }, { guarnicaoId, inicio: '20:00', fim: '08:00' }]);
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala}/vinculos/2026-12`, { itens })).status).toBe(200);
  const alfa = await inserir(api.banco, 'equipe', { unidade_id: api.ids.secao, nome: 'Alfa', tipo: 'pronto', posicao_ciclo: 1 });
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  for (let i = 1; i <= 4; i++) {
    militar[`MIL${i}`] = await inserir(api.banco, 'militar', { matricula: `1016${String(i).padStart(2, '0')}-${i}`, posto_grad_id: sd, nome_guerra: `MIL${i}`, motorista: false, cnh: [], voluntario_pjes: false });
    await inserir(api.banco, 'rastreio', { militar_id: militar[`MIL${i}`], unidade_id: api.ids.secao, equipe_id: alfa, jornada: 'pronto', desde: '2026-11-01' });
  }
  await inserir(api.banco, 'vinculo_externo', { militar_id: militar.MIL1, unidade_id: api.ids.gb, desde: '2026-12-01' });
  // MIL1: o Pronto B do último dia (da própria seção) e o Expediente de uma seção irmã no dia 30; MIL2: o Pronto A de 01/01
  await inserir(api.banco, 'alocacao', { militar_id: militar.MIL1, escala_id: escala, servico_id: sid, turno_id: b, data: ULTIMO, guarnicao_id: guarnicoes[0], funcao_id: motorista, origem: 'manual' });
  await inserir(api.banco, 'alocacao', { militar_id: militar.MIL1, escala_id: null, unidade_id: outraSecao, servico_id: outro, turno_id: outroA, data: '2026-12-30', origem: 'manual' });
  await inserir(api.banco, 'alocacao', { militar_id: militar.MIL2, escala_id: escala, servico_id: sid, turno_id: a, data: PRIMEIRO, guarnicao_id: guarnicoes[0], funcao_id: auxiliar, origem: 'manual' });
});
afterAll(async () => {
  await api.fechar();
});

describe('o painel do dia', () => {
  it.each([[ULTIMO], [PRIMEIRO]])('em %s lê a janela uma vez por pedido, com a Grade de cima também, e a resposta é a do gabarito', async (data) => {
    const daUnidade = await medir((c) => montarPainelDoDia(c, api.ids.secao, militar.MIL1!, data));
    const deCima = await medir((c) => montarPainelDoDia(c, api.ids.secao, militar.MIL1!, data, api.ids.gb));
    guardar(`painel ${data}`, normalizar({ daUnidade: daUnidade.resultado, deCima: deCima.resultado }));
    expect(daUnidade.janela).toBe(1);
    expect(deCima.janela).toBe(1);
  });
});

describe('a janela de alocações', () => {
  const de = '2026-12-30';
  const ate = PRIMEIRO;

  it('lida uma vez, serve a leitura de cada unidade, igual à direta (a marca de outra unidade é da unidade de quem lê)', async () => {
    const ids = [militar.MIL1!, militar.MIL2!];
    // o banco devolve as linhas sem ordem fixa: a comparação as põe em ordem de dia e de serviço
    const pelaData = (x: { data: string; servico: string }, y: { data: string; servico: string }) => x.data.localeCompare(y.data) || x.servico.localeCompare(y.servico);
    const direta = {
      secao: (await horarios.alocacoesDaJanela(api.banco, ids, de, ate, api.ids.secao)).sort(pelaData),
      irma: (await horarios.alocacoesDaJanela(api.banco, ids, de, ate, outraSecao)).sort(pelaData),
    };
    guardar('janela direta', normalizar(direta));
    const { resultado: lida, janela } = await medir((c) => horarios.lerJanela(c, ids, de, ate));
    expect(janela).toBe(1);
    const { resultado: daLida, janela: leituras } = await medir(async (c) => ({
      secao: await horarios.alocacoesDaJanela(c, ids, de, ate, api.ids.secao, lida),
      irma: await horarios.alocacoesDaJanela(c, ids, de, ate, outraSecao, lida),
      soUm: await horarios.alocacoesDaJanela(c, [militar.MIL2!], PRIMEIRO, PRIMEIRO, api.ids.secao, lida),
    }));
    expect(leituras).toBe(0);
    expect(daLida.secao.sort(pelaData)).toEqual(direta.secao);
    expect(daLida.irma.sort(pelaData)).toEqual(direta.irma);
    expect(daLida.soUm).toEqual(direta.secao.filter((a) => a.militarId === militar.MIL2 && a.data === PRIMEIRO));
    expect(direta.secao.some((a) => a.outra)).toBe(true);
  });

  it('a leitura seguinte vê os objetos intactos, mesmo depois de a anterior mudar o nome do serviço (somarOutrasUnidades) e os campos', async () => {
    const ids = [militar.MIL1!];
    const lida = await horarios.lerJanela(api.banco, ids, de, ate);
    const primeira = await horarios.alocacoesDaJanela(api.banco, ids, de, ate, api.ids.secao, lida);
    const antes = structuredClone(primeira);
    const regras = await horarios.horariosDaUnidade(api.banco, api.ids.secao, '2026-12');
    horarios.somarOutrasUnidades(regras, primeira);
    primeira[0]!.servico = 'mudado';
    primeira[0]!.letra = 'C';
    primeira.pop();
    const segunda = await horarios.alocacoesDaJanela(api.banco, ids, de, ate, api.ids.secao, lida);
    expect(segunda).toEqual(antes);
    expect(segunda).not.toBe(primeira);
    expect(segunda.every((a) => !primeira.includes(a))).toBe(true);
  });

  it('a janela enxuta (a Grade) não traz a guarnição nem o turno e só serve a quem também os dispensa', async () => {
    const ids = [militar.MIL1!];
    const enxuta = await horarios.lerJanela(api.banco, ids, de, ate, true);
    const completa = await horarios.alocacoesDaJanela(api.banco, ids, de, ate, api.ids.secao);
    const daEnxuta = await horarios.alocacoesDaJanela(api.banco, ids, de, ate, api.ids.secao, enxuta, true);
    expect(daEnxuta.every((a) => a.guarnicaoId === null && a.turnoId === '')).toBe(true);
    const semVaga = (l: horarios.AlocacaoDaJanela[]) => l.map(({ guarnicaoId: _g, turnoId: _t, ...resto }) => resto).sort((x, y) => x.data.localeCompare(y.data));
    expect(semVaga(daEnxuta)).toEqual(semVaga(completa));
    // quem pede a janela completa não recebe a enxuta: a leitura vai ao banco e traz o turno
    const { resultado, janela } = await medir((c) => horarios.alocacoesDaJanela(c, ids, de, ate, api.ids.secao, enxuta));
    expect(janela).toBe(1);
    expect(resultado.every((a) => a.turnoId !== '')).toBe(true);
    expect(completa.some((a) => a.guarnicaoId !== null)).toBe(true);
  });

  it('sem militar, nada vai ao banco (nem lista vazia lê a tabela inteira)', async () => {
    const { resultado, janela } = await medir(async (c) => [await horarios.lerJanela(c, [], de, ate), await horarios.alocacoesDaJanela(c, [], de, ate, api.ids.secao)] as const);
    expect(janela).toBe(0);
    expect(resultado[1]).toEqual([]);
    expect(await horarios.alocacoesDaJanela(api.banco, [], de, ate, api.ids.secao, resultado[0])).toEqual([]);
  });
});
