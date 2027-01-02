import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco, Consulta } from '../src/banco/banco.ts';
import { executarFusoes, type Fusao } from '../src/heranca/fusoes.ts';
import { bancoDeTeste, inserir } from './banco-teste.ts';

// 9.1.2: a fusão de modelos leva as guarnições cadastradas (Review Focus 2). Ao juntar o modelo A no B, as guarnições de A vão para B; se B já tem uma de mesmo nome na mesma unidade, as duas se juntam e as
// linhas de A passam para a de B (guarnição e modelo no mesmo update); o gatilho do modelo da guarnição não recusa nenhum passo. Árvore da carga base: CBMPE > 2º GB > 1ª SB, 2ª SB. Dados fictícios.
let banco: Banco;
let gb: string;
let sb1: string;
let sb2: string;
let modeloA: string; // o que se junta (de uma seção)
let modeloB: string; // o que sobra (do 2º GB)
let adaptacaoDeA: string;
let servico: string;
let turnoA: string;
let turnoB: string;
let escala: string;
let f1: string;
let f2: string;
const ids: Record<string, string> = {};

const fusao = (): Fusao => ({ cadastro: 'modelo_guarnicao', de: { id: modeloA, unidade: '1ª SB', nome: 'Ronda GF' }, para: { id: modeloB, unidade: '2º GB', nome: 'Ronda GF' }, motivo: 'nome_repetido' });

class Desfazer extends Error {}
/** Roda `fn` numa transação que no fim é desfeita: o banco de teste volta ao que era para o teste seguinte. */
async function simular<T>(fn: (c: Consulta) => Promise<T>): Promise<T> {
  let resultado!: T;
  await banco
    .transacao(async (tx) => {
      resultado = await fn(tx);
      throw new Desfazer();
    })
    .catch((e) => {
      if (!(e instanceof Desfazer)) throw e;
    });
  return resultado;
}

const TABELAS = ['meta_padrao_item', 'meta_dia_item', 'alocacao', 'alocacao_acumulo', 'alocacao_acumulo_retirado', 'remocao', 'funcao_padrao', 'funcao_padrao_acumulo', 'guarnicao_baixa', 'ocorrencia_empenho'];
/** as linhas em que o modelo não é o da guarnição (nem uma adaptação dele): tem de ser nenhuma depois de qualquer passo da fusão */
const desencontradas = async (c: Consulta) => {
  let n = 0;
  for (const t of TABELAS) {
    n += Number((await c.query<{ n: string }>(`select count(*) as n from ${t} x join guarnicao g on g.id = x.guarnicao_id where not (g.modelo_id = any (cadeia_do_modelo(x.modelo_id)))`)).rows[0]!.n);
  }
  return n;
};
const guarnicaoDe = async (c: Consulta, modelo: string, unidade: string, nome: string) =>
  (await c.query<{ id: string }>('select id from guarnicao where modelo_id = $1 and unidade_id = $2 and nome = $3', [modelo, unidade, nome])).rows[0]?.id;

beforeAll(async () => {
  banco = await bancoDeTeste();
  gb = (await banco.query<{ id: string }>("select id from unidade where sigla = '2º GB'")).rows[0]!.id;
  sb1 = (await banco.query<{ id: string }>("select id from unidade where sigla = '1ª SB' and mae_id = $1", [gb])).rows[0]!.id;
  sb2 = (await banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [gb])).rows[0]!.id;
  const posto = (await banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const militar = (n: number) => inserir(banco, 'militar', { matricula: `139${String(n).padStart(3, '0')}-0`, posto_grad_id: posto, nome_guerra: `FIC139${n}`, de_teste: true });
  for (const n of [1, 2, 3, 4]) ids[`m${n}`] = await militar(n);

  modeloA = await inserir(banco, 'modelo_guarnicao', { unidade_id: sb1, nome: 'Ronda GF' });
  modeloB = await inserir(banco, 'modelo_guarnicao', { unidade_id: gb, nome: 'Ronda GF' }); // o mesmo nome que o de A: é o que a fusão junta
  adaptacaoDeA = await inserir(banco, 'modelo_guarnicao', { unidade_id: sb2, nome: 'Ronda GF adaptada', adapta_id: modeloA, adaptacao_desde: '2027-01-01' });
  f1 = await inserir(banco, 'funcao', { unidade_id: gb, nome: 'Função 1 GF' });
  f2 = await inserir(banco, 'funcao', { unidade_id: gb, nome: 'Função 2 GF' });
  servico = await inserir(banco, 'servico', { unidade_id: gb, nome: 'Pronto GF', tipo: 'ordinario', cor: '#2F8F5B' });
  turnoA = await inserir(banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '20:00' });
  turnoB = await inserir(banco, 'turno', { servico_id: servico, letra: 'B', inicio: '20:00', fim: '08:00' });
  escala = await inserir(banco, 'escala', { unidade_id: gb, nome: 'Ordinário GF', titulo: 'GF', militares_doc: 'todos', dias_doc: 'todos' });
  await inserir(banco, 'escala_servico', { escala_id: escala, servico_id: servico, ordem: 1 }, 'escala_id');

  // as guarnições cadastradas: na 1ª SB, a do nome do modelo existe nos dois modelos (as duas se juntam) e uma com nome do usuário só no A; na 2ª SB, só o A
  ids.gA1 = await inserir(banco, 'guarnicao', { modelo_id: modeloA, unidade_id: sb1, nome: 'Ronda GF' });
  ids.gB1 = await inserir(banco, 'guarnicao', { modelo_id: modeloB, unidade_id: sb1, nome: 'Ronda GF' });
  ids.gA3 = await inserir(banco, 'guarnicao', { modelo_id: modeloA, unidade_id: sb1, nome: 'Ronda GF - SEDE' });
  ids.gA2 = await inserir(banco, 'guarnicao', { modelo_id: modeloA, unidade_id: sb2, nome: 'Ronda GF' });

  const aloc = (militar: string, data: string, unidade: string, turno: string, modelo: string, guarnicao: string, funcao: string) =>
    inserir(banco, 'alocacao', { militar_id: militar, escala_id: escala, servico_id: servico, turno_id: turno, data, origem: 'manual', unidade_id: unidade, modelo_id: modelo, guarnicao_id: guarnicao, funcao_id: funcao });
  ids.alA = await aloc(ids.m1!, '2027-04-05', sb1, turnoA, modeloA, ids.gA1!, f1);
  ids.alB = await aloc(ids.m2!, '2027-04-05', sb1, turnoA, modeloB, ids.gB1!, f1);
  ids.alAdaptada = await aloc(ids.m3!, '2027-04-05', sb2, turnoA, adaptacaoDeA, ids.gA2!, f1);
  ids.alSede = await aloc(ids.m4!, '2027-04-05', sb1, turnoB, modeloA, ids.gA3!, f1);
  // o mesmo militar acumula a função 2 nas duas guarnições que se juntam: depois da fusão é um acúmulo só
  await inserir(banco, 'alocacao_acumulo', { alocacao_id: ids.alB, modelo_id: modeloA, guarnicao_id: ids.gA1, funcao_id: f2 });
  await inserir(banco, 'alocacao_acumulo', { alocacao_id: ids.alB, modelo_id: modeloB, guarnicao_id: ids.gB1, funcao_id: f2 });
  await inserir(banco, 'alocacao_acumulo_retirado', { alocacao_id: ids.alA, modelo_id: modeloA, guarnicao_id: ids.gA1, funcao_id: f2 });
  // a função padrão e os acúmulos dela, nas duas
  await inserir(banco, 'funcao_padrao', { escala_id: escala, unidade_id: sb1, mes: '2027-04-01', militar_id: ids.m1, modelo_id: modeloA, guarnicao_id: ids.gA1, funcao_id: f1 });
  await inserir(banco, 'funcao_padrao_acumulo', { escala_id: escala, unidade_id: sb1, mes: '2027-04-01', militar_id: ids.m1, modelo_id: modeloA, guarnicao_id: ids.gA1, funcao_id: f2, ordem: 1 });
  await inserir(banco, 'funcao_padrao_acumulo', { escala_id: escala, unidade_id: sb1, mes: '2027-04-01', militar_id: ids.m1, modelo_id: modeloB, guarnicao_id: ids.gB1, funcao_id: f2, ordem: 2 });
  // a meta da 1ª SB: a guarnição de A e a do usuário
  const versao = await inserir(banco, 'meta_padrao_versao', { unidade_id: sb1, desde: '2027-01-01' });
  ids.itemA = await inserir(banco, 'meta_padrao_item', { versao_id: versao, modelo_id: modeloA, guarnicao_id: ids.gA1, ordem: 1 });
  ids.itemSede = await inserir(banco, 'meta_padrao_item', { versao_id: versao, modelo_id: modeloA, guarnicao_id: ids.gA3, ordem: 2 });
  // as baixas abertas: a da guarnição de B é a mais antiga
  ids.baixaB = await inserir(banco, 'guarnicao_baixa', { modelo_id: modeloB, guarnicao_id: ids.gB1, motivo: 'Mais antiga', desde: '2027-04-01T12:00:00Z' });
  ids.baixaA = await inserir(banco, 'guarnicao_baixa', { modelo_id: modeloA, guarnicao_id: ids.gA1, motivo: 'Mais nova', desde: '2027-04-03T12:00:00Z' });
  ids.baixaSede = await inserir(banco, 'guarnicao_baixa', { modelo_id: modeloA, guarnicao_id: ids.gA3, motivo: 'Só do A', desde: '2027-04-03T12:00:00Z' });
}, 180000);
afterAll(async () => {
  await banco.fechar();
});

describe('a fusão de modelos com guarnições cadastradas', () => {
  it('nenhum passo é recusado: o modelo que se junta some, e nenhuma linha fica com o modelo de uma guarnição que não é dele', async () => {
    const r = await simular(async (c) => {
      const exec = await executarFusoes(c, { fusoes: [fusao()], posses: [], renomeios: [] });
      return { exec, desencontradas: await desencontradas(c), existeA: (await c.query('select 1 from modelo_guarnicao where id = $1', [modeloA])).rows.length };
    });
    expect(r.exec.recusas).toEqual([]);
    expect(r.existeA).toBe(0);
    expect(r.desencontradas).toBe(0);
  });

  it('as guarnições de mesmo nome na mesma unidade se juntam: as linhas de A passam para a de B, com o modelo dela, e a de A sai', async () => {
    await simular(async (c) => {
      await executarFusoes(c, { fusoes: [fusao()], posses: [], renomeios: [] });
      expect(await guarnicaoDe(c, modeloA, sb1, 'Ronda GF')).toBeUndefined();
      const linha = async (id: string) => (await c.query<{ g: string; m: string }>('select guarnicao_id as g, modelo_id as m from alocacao where id = $1', [id])).rows[0]!;
      expect(await linha(ids.alA!)).toEqual({ g: ids.gB1, m: modeloB });
      expect(await linha(ids.alB!)).toEqual({ g: ids.gB1, m: modeloB });
      // a adaptação de A passou a ser do que sobra, e a alocação dela fica com o modelo adaptado, na guarnição (da 2ª SB) que passou para B
      expect((await c.query<{ adapta_id: string }>('select adapta_id from modelo_guarnicao where id = $1', [adaptacaoDeA])).rows[0]!.adapta_id).toBe(modeloB);
      expect(await linha(ids.alAdaptada!)).toEqual({ g: ids.gA2, m: adaptacaoDeA });
      // o retirado e a função padrão foram para a guarnição que sobra
      expect((await c.query<{ g: string; m: string }>('select guarnicao_id as g, modelo_id as m from alocacao_acumulo_retirado where alocacao_id = $1', [ids.alA])).rows).toEqual([{ g: ids.gB1, m: modeloB }]);
      expect((await c.query<{ g: string }>('select guarnicao_id as g from funcao_padrao where militar_id = $1', [ids.m1])).rows).toEqual([{ g: ids.gB1 }]);
    });
  });

  it('o acúmulo da mesma função nas duas guarnições que se juntam vira um só (vale o que o item que sobra já tinha), na alocação e na função padrão', async () => {
    await simular(async (c) => {
      await executarFusoes(c, { fusoes: [fusao()], posses: [], renomeios: [] });
      expect((await c.query('select 1 from alocacao_acumulo where alocacao_id = $1', [ids.alB])).rows).toHaveLength(1);
      expect((await c.query('select 1 from alocacao_acumulo where alocacao_id = $1 and guarnicao_id = $2 and modelo_id = $3', [ids.alB, ids.gB1, modeloB])).rows).toHaveLength(1);
      expect((await c.query('select 1 from funcao_padrao_acumulo where militar_id = $1', [ids.m1])).rows).toHaveLength(1);
    });
  });

  it('a guarnição que não tem par (o nome que o usuário deu, e a da outra unidade) passa para o modelo que sobra, com o nome e as linhas dela', async () => {
    await simular(async (c) => {
      await executarFusoes(c, { fusoes: [fusao()], posses: [], renomeios: [] });
      const sede = (await c.query<{ modelo_id: string; nome: string; unidade_id: string }>('select modelo_id, nome, unidade_id from guarnicao where id = $1', [ids.gA3])).rows[0]!;
      expect(sede).toEqual({ modelo_id: modeloB, nome: 'Ronda GF - SEDE', unidade_id: sb1 });
      expect((await c.query<{ m: string }>('select modelo_id as m from alocacao where id = $1', [ids.alSede])).rows[0]!.m).toBe(modeloB);
      expect((await c.query<{ m: string }>('select modelo_id as m from guarnicao where id = $1', [ids.gA2])).rows[0]!.m).toBe(modeloB);
      expect((await c.query<{ g: string; m: string }>('select guarnicao_id as g, modelo_id as m from meta_padrao_item where id = $1', [ids.itemSede])).rows[0]).toEqual({ g: ids.gA3, m: modeloB });
      // a meta: a guarnição de A (que tinha par) passa à do par
      expect((await c.query<{ g: string }>('select guarnicao_id as g from meta_padrao_item where id = $1', [ids.itemA])).rows[0]!.g).toBe(ids.gB1);
    });
  });

  it('com a baixa aberta nas duas guarnições que se juntam, fica aberta a mais antiga; a outra é encerrada na fusão, com o registro da auditoria', async () => {
    await simular(async (c) => {
      await executarFusoes(c, { fusoes: [fusao()], posses: [], renomeios: [] });
      const abertas = (await c.query<{ id: string }>('select id from guarnicao_baixa where guarnicao_id = $1 and voltou_em is null', [ids.gB1])).rows;
      expect(abertas.map((a) => a.id)).toEqual([ids.baixaB]);
      const encerrada = (await c.query<{ voltou_em: string | null; guarnicao_id: string; modelo_id: string }>('select voltou_em, guarnicao_id, modelo_id from guarnicao_baixa where id = $1', [ids.baixaA])).rows[0]!;
      expect(encerrada.voltou_em).not.toBeNull();
      expect([encerrada.guarnicao_id, encerrada.modelo_id]).toEqual([ids.gB1, modeloB]);
      // a do nome do usuário só tinha par nenhum: continua aberta, agora no modelo que sobra
      expect((await c.query('select 1 from guarnicao_baixa where id = $1 and voltou_em is null', [ids.baixaSede])).rows).toHaveLength(1);
      expect((await c.query("select 1 from auditoria where tabela = 'guarnicao_baixa' and registro_id = $1 and acao = 'update'", [ids.baixaA])).rows.length).toBeGreaterThanOrEqual(1);
    });
  });

  it('sem nenhuma guarnição de mesmo nome, todas as de A passam para B sem conflito', async () => {
    await simular(async (c) => {
      await c.query("update guarnicao set nome = 'Ronda GF - do B' where id = $1", [ids.gB1]);
      const exec = await executarFusoes(c, { fusoes: [fusao()], posses: [], renomeios: [] });
      expect(exec.recusas).toEqual([]);
      expect(Number((await c.query<{ n: string }>('select count(*) as n from guarnicao where modelo_id = $1', [modeloB])).rows[0]!.n)).toBe(4);
      expect(await desencontradas(c)).toBe(0);
    });
  });
});

describe('a junção de modelos de nomes diferentes (6.304)', () => {
  it('as guarnições de nome automático se juntam ("<modelo>" e "<modelo> 2"…); a que o usuário nomeou só muda de modelo, e a unidade não fica com duas ativas do mesmo modelo', async () => {
    await simular(async (c) => {
      // o "Líder" junta-se a "Líder de Guarnição": nomes diferentes, cada um com as guarnições automáticas na 1ª SB
      const fundido = await inserir(c, 'modelo_guarnicao', { unidade_id: sb1, nome: 'Junta GF' });
      const fica = await inserir(c, 'modelo_guarnicao', { unidade_id: gb, nome: 'Junta GF principal' });
      const g = (modelo: string, nome: string) => inserir(c, 'guarnicao', { modelo_id: modelo, unidade_id: sb1, nome });
      const [gF1, gF2, gFUsuario] = [await g(fundido, 'Junta GF'), await g(fundido, 'Junta GF 2'), await g(fundido, 'Junta GF - SEDE')];
      const [gK1, gK2] = [await g(fica, 'Junta GF principal'), await g(fica, 'Junta GF principal 2')];
      const aloc = (militar: string, data: string, modelo: string, guarnicao: string) =>
        inserir(c, 'alocacao', { militar_id: militar, escala_id: escala, servico_id: servico, turno_id: turnoA, data, origem: 'manual', unidade_id: sb1, modelo_id: modelo, guarnicao_id: guarnicao, funcao_id: f1 });
      const daSegunda = await aloc(ids.m1!, '2027-05-03', fundido, gF2);
      const exec = await executarFusoes(c, { fusoes: [{ cadastro: 'modelo_guarnicao', de: { id: fundido, unidade: '1ª SB', nome: 'Junta GF' }, para: { id: fica, unidade: '2º GB', nome: 'Junta GF principal' }, motivo: 'juncao' }], posses: [], renomeios: [] });
      expect(exec.recusas).toEqual([]);
      const doQueFica = (await c.query<{ id: string; nome: string }>('select id, nome from guarnicao where modelo_id = $1 and unidade_id = $2 order by nome', [fica, sb1])).rows;
      expect(doQueFica.map((x) => x.nome)).toEqual(['Junta GF - SEDE', 'Junta GF principal', 'Junta GF principal 2']);
      // as linhas da fundida foram para a guarnição de nome automático correspondente do que fica
      expect((await c.query<{ g: string; m: string }>('select guarnicao_id as g, modelo_id as m from alocacao where id = $1', [daSegunda])).rows[0]).toEqual({ g: gK2, m: fica });
      expect(doQueFica.map((x) => x.id)).toEqual(expect.arrayContaining([gK1, gK2, gFUsuario]));
      expect((await c.query('select 1 from guarnicao where id = any($1::uuid[])', [[gF1, gF2]])).rows).toHaveLength(0);
      expect(await desencontradas(c)).toBe(0);
    });
  });
});
