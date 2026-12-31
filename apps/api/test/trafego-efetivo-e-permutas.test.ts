import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { VersaoGuarnicao } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import { versaoNoMes } from '../src/cadastros/guarnicoes-regras.ts';
import { gravarVersao, versoesDasGuarnicoes, versoesEmVigor } from '../src/cadastros/guarnicoes.ts';
import { montarEfetivoComPrevias } from '../src/escala/efetivo-da-corporacao.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.215: o Efetivo da corporação e as Permutas leem só as versões da guarnição que valem nos meses que o pedido olha, e não a história inteira dela. Cenário fictício, dezembro de 2026: a ABT tem
// 5 versões (2026-03, 06, 09, 11 e 2027-03, esta ainda no futuro; a de 2026-11 é a que vale em dezembro); o Pronto A do dia 10 (Chefe) e o do dia 11 (Motorista) são de dois militares.
// O gabarito `trafego-efetivo-e-permutas.gabarito.json` é a resposta gravada antes das mudanças da 6.215; mude só se a resposta mudar de propósito, e então diga no commit por quê. (Para regravar: GRAVAR_GABARITO=1; os ids entram numerados pela ordem em que aparecem.)
fixarHoje();

let api: ApiDeTeste;
let abt: string;
let chefe: string;
let motorista: string;
let a10: string;
let a11: string;
let autorizada: string;
const MES = '2026-12';
const ARQUIVO_GABARITO = new URL('./trafego-efetivo-e-permutas.gabarito.json', import.meta.url);
const VIGENCIAS = ['2026-03', '2026-06', '2026-09', '2026-11', '2027-03'];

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
  chefe = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Chefe' });
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  const sid = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  const turnoA = await inserir(api.banco, 'turno', { servico_id: sid, letra: 'A', inicio: '08:00', fim: '20:00' });
  const composicao: VersaoGuarnicao['composicao'] = [{ funcaoId: chefe, minimo: 1, maximo: 1, cnhExigida: null }, { funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: 'B' }];
  const g = await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/guarnicoes`, { nome: 'ABT', vigencia: '2026-03', versao: { viatura: 'ABT 2026-03', tipoViatura: 'Auto bomba tanque', prioridade: 1, ativa: true, composicao } });
  abt = (await g.json()).id;
  for (const vigencia of VIGENCIAS.slice(1)) await gravarVersao(api.banco, abt, vigencia, { viatura: `ABT ${vigencia}`, tipoViatura: 'Auto bomba tanque', prioridade: 1, ativa: true, composicao });
  const escala = (await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [sid] })).status).toBe(200);
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala}/vinculos/${MES}`, { itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }] })).status).toBe(200);
  await api.banco.query('insert into escala_estado (escala_id, mes, estado, em_retificacao) values ($1, $2::date, $3, false)', [escala, `${MES}-01`, 'publicada']);
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const militar = async (nome: string, n: number) => {
    const id = await inserir(api.banco, 'militar', { matricula: `1019${String(n).padStart(2, '0')}-${n}`, posto_grad_id: sd, nome_guerra: nome, antiguidade: n, motorista: true, cnh: ['B'] });
    await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-01-01' });
    return id;
  };
  const [m1, m2] = [await militar('UM', 1), await militar('DOIS', 2)];
  const alocar = (militarId: string, data: string, funcaoId: string) => inserir(api.banco, 'alocacao', { militar_id: militarId, escala_id: escala, servico_id: sid, turno_id: turnoA, data, guarnicao_id: abt, funcao_id: funcaoId, origem: 'manual' });
  expect((await api.pedir('admin', 'POST', `/api/unidades/${api.ids.secao}/parametros`, { chave: 'PERMUTA_FUNCOES_DIFERENTES', valor: 'true', vigencia: MES })).status).toBe(201);
  a10 = await alocar(m1, `${MES}-10`, chefe);
  a11 = await alocar(m2, `${MES}-11`, motorista);
});
afterAll(async () => {
  await api.fechar();
});

describe('as versões da guarnição que valem nos meses olhados', () => {
  it('trazem só a versão em vigor no primeiro mês e as que vêm até o último, e dão a mesma versão da história inteira em cada mês', async () => {
    const toda = (await versoesDasGuarnicoes(api.banco, [abt])).get(abt)!;
    expect(toda).toHaveLength(5);
    const { resultado: do10ao12, medida } = await noPedido(() => versoesEmVigor(api.banco, [abt], '2026-10', '2026-12'));
    expect(do10ao12.get(abt)!.map((v) => v.vigencia).sort()).toEqual(['2026-09', '2026-11']);
    // duas consultas (as versões e a composição delas), só com 2 versões x 2 funções
    expect(medida.consultas).toBe(2);
    expect(medida.linhas).toBe(2 + 4);
    const intervalos: [string, string][] = [['2026-02', '2026-04'], ['2026-03', '2026-03'], ['2026-07', '2026-11'], ['2026-12', '2026-12'], ['2027-02', '2027-05'], ['2026-01', '2027-12']];
    for (const [de, ate] of intervalos) {
      const parcial = (await versoesEmVigor(api.banco, [abt], de, ate)).get(abt)!;
      for (let m = de; m <= ate; m = m.slice(5) === '12' ? `${Number(m.slice(0, 4)) + 1}-01` : `${m.slice(0, 5)}${String(Number(m.slice(5)) + 1).padStart(2, '0')}`) {
        expect(versaoNoMes(parcial, m), `${de}..${ate} em ${m}`).toEqual(versaoNoMes(toda, m));
      }
    }
  });

  it('sem guarnição, nada vai ao banco (nem a lista vazia lê a tabela inteira)', async () => {
    const { resultado, medida } = await noPedido(() => versoesEmVigor(api.banco, [], '2026-12', '2026-12'));
    expect(medida.consultas).toBe(0);
    expect(resultado.size).toBe(0);
  });
});

describe('o Efetivo da corporação', () => {
  it('lê só as versões do mês do dia, e a resposta é a do gabarito', async () => {
    const { resultado, medida } = await noPedido(() => montarEfetivoComPrevias(api.banco, api.usuarios.admin, api.ids.secao, `${MES}-10`));
    guardar('efetivo', normalizar(resultado));
    expect(resultado.efetivo.turnos[0]!.guarnicoes[0]!.viatura).toBe('ABT 2026-11');
    // antes: 8 consultas, 20 linhas e 2.149 bytes (as 5 versões e as 10 composições da ABT, e não só a do mês)
    expect(medida.consultas).toBeLessThanOrEqual(8);
    expect(medida.linhas).toBeLessThanOrEqual(8);
    expect(medida.bytesLidos).toBeLessThanOrEqual(950);
  });
});

describe('as Permutas', () => {
  it('registrar a troca de duas funções lê só a versão do mês de cada vaga, e o resultado é o mesmo', async () => {
    const { resultado: r, medida } = await noPedido(() => api.pedir('gestorGb', 'POST', '/api/permutas', { alocacaoA: a10, alocacaoB: a11, motivo: 'Troca combinada entre os dois', comoGestor: 'autorizar' }));
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    autorizada = ((await r.clone().json()) as { id: string }).id;
    // as duas alocações trocaram de dono, cada uma na função de antes
    const donos = (await api.banco.query<{ id: string; nome_guerra: string; funcao_id: string }>('select a.id, m.nome_guerra, a.funcao_id from alocacao a join militar m on m.id = a.militar_id where a.id = any($1::uuid[])', [[a10, a11]])).rows;
    expect(donos.map((d) => [d.id === a10 ? 'dia 10' : 'dia 11', d.nome_guerra, d.funcao_id === chefe ? 'Chefe' : 'Motorista']).sort()).toEqual([['dia 10', 'DOIS', 'Chefe'], ['dia 11', 'UM', 'Motorista']]);
    // antes: 83 consultas, 164 linhas e 18.395 bytes (as 5 versões e as 10 composições da ABT lidas a cada vaga, e não só a do mês)
    expect(medida.consultas).toBeLessThanOrEqual(83);
    expect(medida.linhas).toBeLessThanOrEqual(68);
    // 6.265: +47 bytes, a coluna `quem_tira` (a marca "Quem tira" do serviço) nas alocações da janela; o teto passou de 8.600 para 8.700
    // 6.325.1: +42 bytes (o id e a sigla da unidade da permuta, na leitura que o registro devolve): a medida foi a 8.710, e o teto passou de 8.700 para 8.720
    expect(medida.bytesLidos).toBeLessThanOrEqual(8_720);
  });

  it('a lista da unidade (6.325.1) traz a permuta com a unidade e o nível de quem vê, com poucas leituras', async () => {
    const { resultado: r, medida } = await noPedido(() => api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.secao}/permutas?mes=${MES}`));
    expect(r.status).toBe(200);
    const lista = (await r.json()) as { unidade: { sigla: string }; podeDecidir?: boolean; podeEscalar?: boolean }[];
    expect(lista.map((p) => [p.unidade.sigla, p.podeDecidir, p.podeEscalar])).toEqual([['1ª SB', true, true]]);
    // 6.325.1: a lista de uma permuta, com as duas checagens de nível (escalar e decidir) numa unidade só: 7 consultas, 8 linhas e cerca de 640 bytes
    expect(medida.consultas).toBeLessThanOrEqual(7);
    expect(medida.linhas).toBeLessThanOrEqual(8);
    expect(medida.bytesLidos).toBeLessThanOrEqual(660);
  });

  it('o documento para o SEI (6.327) lê a permuta, a juntada, o endereço, quem autorizou e as unidades de cima, com poucas leituras', async () => {
    const { resultado: r, medida } = await noPedido(() => api.pedir('gestorGb', 'GET', `/api/permutas/${autorizada}/documento-sei`));
    expect(r.status).toBe(200);
    // 6.327: medido em 10 consultas, 20 linhas e 1.127 bytes (a sessão e o acesso, a situação, a juntada, a permuta com os itens, o endereço, quem autorizou e as siglas da cadeia)
    expect(medida.consultas).toBeLessThanOrEqual(10);
    expect(medida.linhas).toBeLessThanOrEqual(20);
    expect(medida.bytesLidos).toBeLessThanOrEqual(1_200);
  });
});
