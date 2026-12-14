import { somarMeses, type MeuVoluntariado, type VoluntariadoDoMilitar } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { comUsuario } from '../src/banco/banco.ts';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { bancoDoEspelho } from '../src/laboratorio/banco-do-espelho.ts';
import { equipePadrao, inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.186 (decisão de 14/12): no voluntariado o serviço só existe a partir da prévia. O rascunho não ocupa nem apaga; lançar a prévia apaga; depois dela, escalar apaga na hora. Cenário fictício (D7):
// quatro militares, um por equipe do ciclo, cada um com o mês seguinte inteiro marcado, e a pré-escala do Pronto A (08h–20h).
let api: ApiDeTeste;
let escala: string;
let pronto: string;
let turnoA: string;
let alfa: string;
const equipes: Pessoa[] = [];
const hoje = hojeRecife();
const atual = hoje.slice(0, 7);
const mes = somarMeses(atual, 1);
const dia = (n: number, m = mes) => `${m}-${String(n).padStart(2, '0')}`;
const HORAS = [{ inicio: '00:00', fim: '24:00' }];

const conta = async (sql: string, params: unknown[] = []) => (await api.banco.query<{ n: number }>(sql, params)).rows[0]!.n;
const alocacoes = () => conta('select count(*)::int as n from alocacao');
/** Quantos dias do mês seguinte ainda estão inteiros marcados, somando os quatro. */
const inteiros = () => conta("select count(*)::int as n from disponibilidade where inicio_min = 0 and fim_min = 1440 and to_char(data, 'YYYY-MM') = $1", [mes]);
const apagados = async () =>
  (await api.banco.query<{ usuario_id: string | null; militar_id: string; data: string }>("select usuario_id, militar_id, to_char(data, 'YYYY-MM-DD') as data from registro_de_alteracao where tipo = 'voluntariado_apagado'")).rows;
const marcar = (militarId: string, data: string, inicio = 0, fim = 24) =>
  api.banco.query("insert into disponibilidade (militar_id, data, inicio_min, fim_min, origem) values ($1, $2, $3, $4, 'militar')", [militarId, data, inicio * 60, fim * 60]);
const marcarTudo = async () => {
  for (const p of equipes) {
    for (let d = dia(1); d.slice(0, 7) === mes; d = somarDias(d, 1)) await marcar(p.militarId, d);
  }
};
const escalarAMao = (militarId: string, data: string, escalaId = escala, unidadeId = api.ids.secao) =>
  comUsuario(api.banco, api.usuarios.escalante, (tx) => inserir(tx, 'alocacao', { militar_id: militarId, escala_id: escalaId, unidade_id: unidadeId, servico_id: pronto, turno_id: turnoA, data, origem: 'manual' }));
/** Põe o Pronto na escala direto no banco (a rota só deixa os serviços que a unidade dona enxerga). */
const comOPronto = (escalaId: string) => api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escalaId, pronto]);
const preEscala = async () => {
  const r = await api.pedir('escalante', 'POST', `/api/escalas/${escala}/mes/${mes}/pre-escala`, { equipeDia1Id: alfa });
  expect(r.status).toBe(201);
};
const passar = async (para: 'previa' | 'publicar', m = mes, quem: 'escalante' | 'gestorGb' = 'escalante') => expect((await api.pedir(quem, 'POST', `/api/escalas/${escala}/mes/${m}/${para}`)).status).toBe(200);
const servicosVistos = async (quem: 'escalante' | 'semPapel' | 'admin', p: Pessoa) => ((await (await api.pedir(quem, 'GET', `/api/militares/${p.militarId}/voluntariado/${mes}`)).json()) as VoluntariadoDoMilitar).servicos;
/** Um dia em que o militar da equipe Alfa está no Pronto A pela pré-escala. */
const diaDeServico = async (p: Pessoa) => (await api.banco.query<{ d: string }>("select to_char(data, 'YYYY-MM-DD') as d from alocacao where militar_id = $1 order by data limit 1", [p.militarId])).rows[0]!.d;

beforeAll(async () => {
  api = await montarApi();
  const secao = `/api/unidades/${api.ids.secao}`;
  const s = (await (await api.pedir('escalante', 'POST', `${secao}/servicos`, { nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json()) as { id: string };
  pronto = s.id;
  turnoA = (await (await api.pedir('escalante', 'POST', `/api/servicos/${pronto}/turnos`, { letra: 'A', inicio: '08:00', fim: '20:00' })).json()).turnos[0].id;
  escala = (await (await api.pedir('escalante', 'POST', `${secao}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [pronto] })).status).toBe(200);
  for (const [i, nome] of ['Alfa', 'Bravo', 'Charlie', 'Delta'].entries()) {
    const equipeId = await equipePadrao(api.banco, nome);
    if (nome === 'Alfa') alfa = equipeId;
    const p = await entrarComo(api, { matricula: `10720${i}-${i}`, nome: `EQUIPE${nome.toUpperCase()}` });
    await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: api.ids.secao, equipe_id: equipeId, jornada: 'pronto', desde: `${atual}-01` });
    equipes.push(p);
  }
});
afterAll(async () => {
  await api.fechar();
});
beforeEach(async () => {
  for (const tabela of ['registro_de_alteracao', 'escala_estado', 'alocacao', 'disponibilidade', 'voluntariado_lancamento']) await api.banco.query(`delete from ${tabela}`);
});

describe('o rascunho não ocupa nem apaga', () => {
  it('a pré-escala gerada em rascunho deixa as marcas, e ninguém vê o serviço no voluntariado (nem o escalante, nem a conta sem nível)', async () => {
    await marcarTudo();
    const antes = await inteiros();
    await preEscala();
    expect(await alocacoes()).toBeGreaterThan(0);
    expect(await inteiros()).toBe(antes);
    expect(await apagados()).toEqual([]);
    const p = equipes[0]!;
    for (const quem of ['escalante', 'semPapel', 'admin'] as const) expect(await servicosVistos(quem, p)).toEqual([]);
    expect(((await (await p.pedir('GET', `/api/eu/voluntariado/${mes}`)).json()) as MeuVoluntariado).servicos).toEqual([]);
  });

  it('o horário do serviço em rascunho se marca e se desmarca, pelo PATCH do militar e pelo do escalante', async () => {
    await preEscala();
    const p = equipes[0]!;
    const d = await diaDeServico(p);
    expect((await p.pedir('PATCH', `/api/eu/voluntariado/${mes}`, { dias: [{ data: d, faixas: HORAS }] })).status).toBe(200);
    expect((await api.pedir('escalante', 'PATCH', `/api/militares/${p.militarId}/voluntariado/${mes}`, { dias: [{ data: d, faixas: [] }] })).status).toBe(200);
    // depois de o escalante apagar, o militar marca de novo o dia inteiro
    expect((await p.pedir('PATCH', `/api/eu/voluntariado/${mes}`, { dias: [{ data: d, faixas: [{ inicio: '00:00', fim: '24:00' }] }] })).status).toBe(200);
  });
});

describe('a prévia', () => {
  it('lançar a prévia apaga as marcas do horário, registra quem lançou, e o serviço passa a aparecer e a travar', async () => {
    await marcarTudo();
    await preEscala();
    const n = await alocacoes();
    const antes = await inteiros();
    await passar('previa');
    expect(await inteiros()).toBe(antes - n);
    const registro = await apagados();
    expect(registro).toHaveLength(n);
    expect(new Set(registro.map((r) => r.usuario_id))).toEqual(new Set([api.usuarios.escalante]));
    const p = equipes[0]!;
    const d = await diaDeServico(p);
    expect((await api.banco.query<{ v: string }>("select inicio_min / 60 || '-' || fim_min / 60 as v from disponibilidade where militar_id = $1 and data = $2 order by inicio_min", [p.militarId, d])).rows.map((r) => r.v)).toEqual(['0-8', '20-24']);
    for (const quem of ['escalante', 'semPapel'] as const) expect((await servicosVistos(quem, p)).map((x) => x.data)).toContain(d);
    expect((await p.pedir('PATCH', `/api/eu/voluntariado/${mes}`, { dias: [{ data: d, faixas: HORAS }] })).status).toBe(409);
  });

  it('publicar direto do rascunho também apaga; publicar o que já teve prévia não registra de novo', async () => {
    await marcarTudo();
    await preEscala();
    const n = await alocacoes();
    await passar('publicar', mes, 'gestorGb');
    expect(await apagados()).toHaveLength(n);
    await passar('publicar', mes, 'gestorGb');
    await api.banco.query('delete from escala_estado');
    await api.banco.query('delete from registro_de_alteracao');
    await api.banco.query('delete from disponibilidade');
    await marcarTudo();
    await passar('previa');
    await passar('publicar', mes, 'gestorGb');
    expect(await apagados()).toHaveLength(n);
  });

  it('depois da prévia desfeita, gerar de novo em rascunho não mexe em nada', async () => {
    await preEscala();
    await passar('previa');
    await api.banco.query('delete from escala_estado');
    await api.banco.query('delete from alocacao');
    await marcarTudo();
    const antes = await inteiros();
    await preEscala();
    expect(await alocacoes()).toBeGreaterThan(0);
    expect(await inteiros()).toBe(antes);
    expect(await apagados()).toEqual([]);
    expect(await servicosVistos('escalante', equipes[0]!)).toEqual([]);
  });

  it('numa escala já em prévia, escalar à mão apaga na hora', async () => {
    await passar('previa');
    const p = equipes[1]!;
    await marcar(p.militarId, dia(10));
    await escalarAMao(p.militarId, dia(10));
    expect((await apagados()).map((r) => [r.militar_id, r.data, r.usuario_id])).toEqual([[p.militarId, dia(10), api.usuarios.escalante]]);
    expect(await inteiros()).toBe(0);
  });

  it('o estado de outro mês não conta', async () => {
    await passar('previa', somarMeses(mes, 1));
    const p = equipes[0]!;
    await marcar(p.militarId, dia(10));
    await escalarAMao(p.militarId, dia(10));
    expect(await inteiros()).toBe(1);
    expect(await servicosVistos('escalante', p)).toEqual([]);
  });

  it('o estado é da unidade da alocação: a prévia da unidade dona não conta para a alocação da unidade de baixo, e a da unidade de baixo apaga só a dela', async () => {
    const doGb = (await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/escalas`, { nome: 'Do grupamento' })).json()).id as string;
    await comOPronto(doGb);
    const [deBaixo, deCima] = [equipes[0]!, equipes[1]!];
    for (const p of [deBaixo, deCima]) await marcar(p.militarId, dia(10));
    await escalarAMao(deBaixo.militarId, dia(10), doGb, api.ids.secao);
    await escalarAMao(deCima.militarId, dia(10), doGb, api.ids.gb);
    const estado = (unidadeId: string) => inserir(api.banco, 'escala_estado', { escala_id: doGb, unidade_id: unidadeId, mes: `${mes}-01`, estado: 'previa' });
    await estado(api.ids.gb);
    expect((await apagados()).map((r) => r.militar_id)).toEqual([deCima.militarId]);
    expect(await servicosVistos('admin', deBaixo)).toEqual([]);
    await estado(api.ids.secao);
    expect((await apagados()).map((r) => r.militar_id).sort()).toEqual([deBaixo.militarId, deCima.militarId].sort());
  });

  it('mudar a alocação de uma escala em rascunho para uma em prévia apaga na hora', async () => {
    const outra = (await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: 'Rascunho' })).json()).id as string;
    await comOPronto(outra);
    await passar('previa');
    const p = equipes[2]!;
    await marcar(p.militarId, dia(10));
    const id = await escalarAMao(p.militarId, dia(10), outra);
    expect(await inteiros()).toBe(1);
    await api.banco.query('update alocacao set escala_id = $2 where id = $1', [id, escala]);
    expect(await apagados()).toHaveLength(1);
  });

  it('lançar a prévia do mês em curso só apaga de hoje em diante', async () => {
    const p = equipes[0]!;
    const ontem = somarDias(hoje, -1);
    await marcar(p.militarId, ontem);
    await marcar(p.militarId, hoje);
    await escalarAMao(p.militarId, ontem);
    await escalarAMao(p.militarId, hoje);
    // a prévia de cada mês tocado (no dia 1º, ontem é do mês anterior)
    for (const m of new Set([ontem.slice(0, 7), atual])) await inserir(api.banco, 'escala_estado', { escala_id: escala, mes: `${m}-01`, estado: 'previa' });
    expect((await apagados()).map((r) => r.data)).toEqual([hoje]);
  });
});

describe('no espelho do Laboratório', () => {
  it('lançar a prévia apaga as marcas do espelho e não toca no real', async () => {
    const lab = await montarApi(undefined, { espelho: true });
    try {
      const espelho = bancoDoEspelho(lab.banco);
      const um = async (sql: string, params: unknown[] = []) => (await espelho.query<{ v: string }>(sql, params)).rows[0]!.v;
      const unidade = await um("select id as v from unidade where sigla = '1ª SB'");
      const militar = await um('select id as v from militar order by matricula limit 1');
      const escalaDoLab = await um("insert into escala (unidade_id, nome, titulo, militares_doc, dias_doc) values ($1, 'Prévia do lab', 'PRÉVIA DO LAB', 'escalados', 'todos') returning id as v", [unidade]);
      const servico = await um("insert into servico (unidade_id, nome, tipo, cor) values ($1, 'Guarda do lab', 'ordinario', '#2F8F5B') returning id as v", [unidade]);
      await espelho.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escalaDoLab, servico]);
      const turno = await um("insert into turno (servico_id, letra, inicio, fim) values ($1, 'A', '08:00', '16:00') returning id as v", [servico]);
      await espelho.query('delete from disponibilidade where militar_id = $1', [militar]);
      await espelho.query("insert into disponibilidade (militar_id, data, inicio_min, fim_min, origem) values ($1, $2, 0, 1440, 'militar')", [militar, dia(10)]);
      await espelho.query("insert into alocacao (militar_id, escala_id, unidade_id, servico_id, turno_id, data, origem) values ($1, $2, $3, $4, $5, $6, 'manual')", [militar, escalaDoLab, unidade, servico, turno, dia(10)]);
      const marcas = async () => Number(await um('select count(*)::int as v from disponibilidade where militar_id = $1', [militar]));
      expect(await marcas()).toBe(1);
      await espelho.query("insert into escala_estado (escala_id, unidade_id, mes, estado) values ($1, $2, $3, 'previa')", [escalaDoLab, unidade, `${mes}-01`]);
      expect(await marcas()).toBe(2);
      expect((await espelho.query("select 1 from registro_de_alteracao where tipo = 'voluntariado_apagado' and militar_id = $1", [militar])).rows).toHaveLength(1);
      expect((await lab.banco.query("select 1 from registro_de_alteracao where tipo = 'voluntariado_apagado'")).rows).toEqual([]);
    } finally {
      await lab.fechar();
    }
  });
});
