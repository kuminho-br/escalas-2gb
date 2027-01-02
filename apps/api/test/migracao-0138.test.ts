import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { estruturaDoSchema, PASTA_MIGRACOES, SCHEMA_ESPELHO } from '../src/banco/migrar.ts';
import { bancoComEspelho } from './apoio-api.ts';
import { bancoDeTesteAte, inserir } from './banco-teste.ts';

// 9.1.2: a guarnição como cadastro, preso ao modelo (migração 0138, ADITIVA). O banco parte da 0137, recebe dados fictícios só com o modelo (como a 9.1.1 grava), aplica a 0138 e confere: cada par
// (modelo de origem, unidade) ganha uma guarnição, todas as linhas ficam com a dela, as restrições novas valem, e o código de antes (que não manda a guarnição) continua gravando. Dados fictícios.
let banco: Banco;
let gb: string;
let sb1: string;
let sb2: string;
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0138_guarnicao.sql'), 'utf8');
const id = async (q: string, p: unknown[] = []) => (await banco.query<{ id: string }>(q, p)).rows[0]!.id;
const um = async <T extends Record<string, unknown>>(q: string, p: unknown[] = []) => (await banco.query<T>(q, p)).rows[0]!;
const guarnicao = (modelo: string, unidade: string) => id('select id from guarnicao where modelo_id = $1 and unidade_id = $2 order by criada_em, id limit 1', [modelo, unidade]);

const m = {} as Record<'abs' | 'abt' | 'absAdaptada' | 'soFuncaoPadrao' | 'soRemocao' | 'soPermuta' | 'soBaixa' | 'soEmpenho' | 'irmas' | 'irmaNaSb1' | 'irmaNaSb2', string>; // os modelos
const f = {} as Record<'f1' | 'f2' | 'f3', string>; // as funções
const p = {} as Record<'m1' | 'm2' | 'm3' | 'm4' | 'm5' | 'm6', string>; // os militares
const a = {} as Record<'naAdaptada' | 'naAbt' | 'naAbsDaSb2' | 'outraNaAbsDaSb2' | 'semModelo' | 'irmaNaSb1' | 'outraIrmaNaSb1' | 'irmaNaSb2', string>; // as alocações
let servico: string;
let turno: string;
let escala: string;
let ocorrenciaDaSb1: string;
let ocorrenciaDaSb1Outra: string;
let posto: string;
let metaPadraoSb1: string;
let metaPadraoSb2: string;
let metaDia: string;
let baixaDaAbs: string;
let baixaSo: string;
let empenhoDaAbs: string;
let empenhoSo: string;
let baixaDaIrmaNaSb1: string;
let baixaDaIrmaNaSb2: string;
let empenhoDaIrmaNaSb1: string;
let empenhoDaIrmaNaSb2: string;
let permutaEntreSecoes: string;
let remocao: string;
let contagemAntes: Record<string, number>;

const TABELAS = ['meta_padrao_item', 'meta_dia_item', 'alocacao', 'alocacao_acumulo', 'alocacao_acumulo_retirado', 'remocao', 'funcao_padrao', 'funcao_padrao_acumulo', 'guarnicao_baixa', 'ocorrencia_empenho'];

let sequencia = 0;
const militar = (nome: string) => inserir(banco, 'militar', { matricula: `138${String(++sequencia).padStart(3, '0')}-0`, posto_grad_id: posto, nome_guerra: nome, de_teste: true });

beforeAll(async () => {
  banco = await bancoDeTesteAte('0138');
  gb = await id("select id from unidade where sigla = '2º GB'");
  sb1 = await id("select id from unidade where sigla = '1ª SB' and mae_id = $1", [gb]);
  const tipo = (await um<{ tipo: string }>('select tipo from unidade where id = $1', [sb1])).tipo;
  sb2 = await inserir(banco, 'unidade', { tipo, sigla: '2ª SB 138', nome: 'Seção fictícia 138', mae_id: gb, desde: '2026-11-01' });
  posto = await id('select id from posto_grad limit 1');

  // os modelos (a tabela já se chama modelo_guarnicao): a ABS do 2º GB, a ABT da 1ª SB, a adaptação da ABS feita pela 1ª SB e um modelo que só aparece em cada tabela
  m.abs = await inserir(banco, 'modelo_guarnicao', { unidade_id: gb, nome: 'ABS 138' });
  m.abt = await inserir(banco, 'modelo_guarnicao', { unidade_id: sb1, nome: 'ABT 138' });
  m.absAdaptada = await inserir(banco, 'modelo_guarnicao', { unidade_id: sb1, nome: 'ABS 138 adaptada', adapta_id: m.abs, adaptacao_desde: '2027-01-01' });
  for (const [k, nome] of [['soFuncaoPadrao', 'Só função padrão 138'], ['soRemocao', 'Só remoção 138'], ['soPermuta', 'Só permuta 138'], ['soBaixa', 'Só baixa 138'], ['soEmpenho', 'Só empenho 138']] as const)
    m[k] = await inserir(banco, 'modelo_guarnicao', { unidade_id: gb, nome });
  // duas adaptações do mesmo modelo (uma em cada seção): a baixa e o empenho de cada uma são da guarnição da seção dela
  m.irmas = await inserir(banco, 'modelo_guarnicao', { unidade_id: gb, nome: 'Irmãs 138' });
  m.irmaNaSb1 = await inserir(banco, 'modelo_guarnicao', { unidade_id: sb1, nome: 'Irmãs 138 na 1ª SB', adapta_id: m.irmas, adaptacao_desde: '2027-01-01' });
  m.irmaNaSb2 = await inserir(banco, 'modelo_guarnicao', { unidade_id: sb2, nome: 'Irmãs 138 na 2ª SB', adapta_id: m.irmas, adaptacao_desde: '2027-01-01' });
  for (const k of ['f1', 'f2', 'f3'] as const) f[k] = await inserir(banco, 'funcao', { unidade_id: gb, nome: `Função ${k} 138` });
  for (const k of ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'] as const) p[k] = await militar(`FIC138${k}`);

  servico = await inserir(banco, 'servico', { unidade_id: gb, nome: 'Pronto 138', tipo: 'ordinario', cor: '#2F8F5B' });
  turno = await inserir(banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '20:00' });
  escala = await inserir(banco, 'escala', { unidade_id: gb, nome: 'Ordinário 138', titulo: 'Escala 138', militares_doc: 'todos', dias_doc: 'todos' });
  await inserir(banco, 'escala_servico', { escala_id: escala, servico_id: servico, ordem: 1 }, 'escala_id');
  const aloc = (militarId: string, data: string, unidade: string, extra: Record<string, unknown>) =>
    inserir(banco, 'alocacao', { militar_id: militarId, escala_id: escala, servico_id: servico, turno_id: turno, data, origem: 'manual', unidade_id: unidade, ...extra });

  // a meta (guarda o modelo de origem) e a alocação (guarda o adaptado): a 1ª SB tem a ABS e a ABT; a 2ª SB, a ABS
  metaPadraoSb1 = await inserir(banco, 'meta_padrao_versao', { unidade_id: sb1, desde: '2027-01-01' });
  await inserir(banco, 'meta_padrao_item', { versao_id: metaPadraoSb1, modelo_id: m.abs, ordem: 1 });
  await inserir(banco, 'meta_padrao_item', { versao_id: metaPadraoSb1, modelo_id: m.abt, ordem: 2 });
  metaPadraoSb2 = await inserir(banco, 'meta_padrao_versao', { unidade_id: sb2, desde: '2027-01-01' });
  await inserir(banco, 'meta_padrao_item', { versao_id: metaPadraoSb2, modelo_id: m.abs, ordem: 1 });
  metaDia = await inserir(banco, 'meta_dia', { unidade_id: sb1, data: '2027-02-03' });
  await inserir(banco, 'meta_dia_item', { meta_dia_id: metaDia, modelo_id: m.abs, ordem: 1 });

  a.naAdaptada = await aloc(p.m1, '2027-02-03', sb1, { modelo_id: m.absAdaptada, funcao_id: f.f1 });
  a.naAbt = await aloc(p.m2, '2027-02-03', sb1, { modelo_id: m.abt, funcao_id: f.f1 });
  a.naAbsDaSb2 = await aloc(p.m3, '2027-02-04', sb2, { modelo_id: m.abs, funcao_id: f.f1 });
  a.outraNaAbsDaSb2 = await aloc(p.m5, '2027-02-04', sb2, { modelo_id: m.abs, funcao_id: f.f1 });
  a.semModelo = await aloc(p.m4, '2027-02-03', sb1, {});
  // em 07/02 a adaptação da 1ª SB tem duas alocações (a da 2ª SB, uma só): a baixa e o empenho de cada adaptação ficam na seção dela
  a.irmaNaSb1 = await aloc(p.m1, '2027-02-07', sb1, { modelo_id: m.irmaNaSb1, funcao_id: f.f1 });
  a.outraIrmaNaSb1 = await aloc(p.m2, '2027-02-07', sb1, { modelo_id: m.irmaNaSb1, funcao_id: f.f1 });
  a.irmaNaSb2 = await aloc(p.m3, '2027-02-07', sb2, { modelo_id: m.irmaNaSb2, funcao_id: f.f1 });
  await inserir(banco, 'alocacao_acumulo', { alocacao_id: a.naAbt, modelo_id: m.abs, funcao_id: f.f2 });
  await inserir(banco, 'alocacao_acumulo_retirado', { alocacao_id: a.naAbt, modelo_id: m.abs, funcao_id: f.f3 });

  const acumulos = JSON.stringify([{ modeloId: m.absAdaptada, funcaoId: f.f2, extra: 'fica' }, { modeloId: m.abt, funcaoId: f.f3 }]);
  remocao = await id(
    `insert into remocao (militar_id, escala_id, unidade_id, servico_id, turno_id, data, modelo_id, funcao_id, acumulos) values ($1, $2, $3, $4, $5, '2027-02-06', $6, $7, $8::jsonb) returning id`,
    [p.m6, escala, sb1, servico, turno, m.soRemocao, f.f1, acumulos],
  );

  await inserir(banco, 'funcao_padrao', { escala_id: escala, unidade_id: sb1, mes: '2027-02-01', militar_id: p.m1, modelo_id: m.soFuncaoPadrao, funcao_id: f.f1 });
  await inserir(banco, 'funcao_padrao_acumulo', { escala_id: escala, unidade_id: sb1, mes: '2027-02-01', militar_id: p.m1, modelo_id: m.abs, funcao_id: f.f2, ordem: 1 });

  // a baixa e o empenho: a ABS foi alocada na 2ª SB em 04/02 (duas vezes) e na 1ª SB em 03/02 (uma vez, pela adaptação); o modelo sem alocação cai na unidade dona dele
  baixaDaAbs = await inserir(banco, 'guarnicao_baixa', { modelo_id: m.abs, motivo: 'Baixa 138', desde: '2027-02-04T15:00:00Z' });
  baixaSo = await inserir(banco, 'guarnicao_baixa', { modelo_id: m.soBaixa, motivo: 'Baixa sem alocação 138', desde: '2027-02-04T15:00:00Z' });
  await inserir(banco, 'municipio', { codigo_ibge: '2600138', nome: 'Vila Fictícia 138' });
  const natureza = await inserir(banco, 'ocorrencia_natureza', { nome: 'Natureza 138' });
  const usuario = await inserir(banco, 'usuario', { nome: 'Usuário 138', email: 'u138@exemplo.test', militar_id: p.m1 });
  const ocorrencia = (dia: string) =>
    inserir(banco, 'ocorrencia', { unidade_id: sb1, codigo_ibge: '2600138', natureza_id: natureza, acionada_em: `${dia}T15:00:00Z`, dia_de_servico: dia, turno_do_mapa: 1, registrada_por: usuario });
  ocorrenciaDaSb1 = await ocorrencia('2027-02-04');
  ocorrenciaDaSb1Outra = await ocorrencia('2027-02-05');
  empenhoDaAbs = await inserir(banco, 'ocorrencia_empenho', { ocorrencia_id: ocorrenciaDaSb1, modelo_id: m.abs, empenhada_em: '2027-02-04T15:01:00Z', empenhada_por: usuario });
  baixaDaIrmaNaSb1 = await inserir(banco, 'guarnicao_baixa', { modelo_id: m.irmaNaSb1, motivo: 'Irmã da 1ª SB 138', desde: '2027-02-07T15:00:00Z' });
  baixaDaIrmaNaSb2 = await inserir(banco, 'guarnicao_baixa', { modelo_id: m.irmaNaSb2, motivo: 'Irmã da 2ª SB 138', desde: '2027-02-07T15:00:00Z' });
  const ocorrenciaDasIrmas = await ocorrencia('2027-02-07');
  empenhoDaIrmaNaSb1 = await inserir(banco, 'ocorrencia_empenho', { ocorrencia_id: ocorrenciaDasIrmas, modelo_id: m.irmaNaSb1, empenhada_em: '2027-02-07T15:01:00Z', empenhada_por: usuario });
  empenhoDaIrmaNaSb2 = await inserir(banco, 'ocorrencia_empenho', { ocorrencia_id: ocorrenciaDasIrmas, modelo_id: m.irmaNaSb2, empenhada_em: '2027-02-07T15:02:00Z', empenhada_por: usuario });
  empenhoSo = await inserir(banco, 'ocorrencia_empenho', { ocorrencia_id: ocorrenciaDaSb1Outra, modelo_id: m.soEmpenho, empenhada_em: '2027-02-05T15:01:00Z', empenhada_por: usuario });

  // a permuta entre dois militares (o 2º item guarda um modelo que só aparece nela)
  await banco.transacao(async (tx) => {
    const permuta = (await tx.query<{ id: string }>("insert into permuta (mes, unidade_id, numero, ano, motivo, situacao, registrada_como) values ('2027-02-01', $1, 1, 2027, 'teste', 'autorizada', 'gestor') returning id", [sb1])).rows[0]!.id;
    await tx.query(
      `insert into permuta_item (permuta_id, alocacao_id, militar_original_id, militar_novo_id, data, servico_id, turno_id, modelo_original_id, modelo_depois_id)
        values ($1, $2, $3, $4, '2027-02-03', $7, $8, $5, $6), ($1, null, $4, $3, '2027-02-03', $7, $8, $9, null)`,
      [permuta, a.naAdaptada, p.m1, p.m2, m.absAdaptada, m.abt, servico, turno, m.soPermuta],
    );
  });

  // a permuta entre seções: a unidade dela é a de cima (o 2º GB), e as alocações são da 1ª SB e da 2ª SB
  await banco.transacao(async (tx) => {
    permutaEntreSecoes = (await tx.query<{ id: string }>("insert into permuta (mes, unidade_id, numero, ano, motivo, situacao, registrada_como) values ('2027-02-01', $1, 3, 2027, 'entre seções', 'autorizada', 'gestor') returning id", [gb])).rows[0]!.id;
    await tx.query(
      `insert into permuta_item (permuta_id, alocacao_id, militar_original_id, militar_novo_id, data, servico_id, turno_id, modelo_original_id, modelo_depois_id)
        values ($1, $2, $3, $4, '2027-02-07', $7, $8, $5, $5), ($1, $6, $4, $3, '2027-02-07', $7, $8, $9, $9)`,
      [permutaEntreSecoes, a.outraIrmaNaSb1, p.m2, p.m3, m.irmaNaSb1, a.irmaNaSb2, servico, turno, m.irmaNaSb2],
    );
  });

  contagemAntes = {};
  for (const t of [...TABELAS, 'permuta_item']) contagemAntes[t] = Number((await um<{ n: string }>(`select count(*) as n from ${t}`)).n);
  await banco.exec(sql());
}, 180000);
afterAll(async () => {
  await banco.fechar();
});

describe('a migração 0138: o preenchimento', () => {
  it('cada par (modelo de origem, unidade) que aparece em alguma tabela ganha uma guarnição com o nome do modelo, e só esses', async () => {
    const lista = (await banco.query<{ v: string }>("select m.nome || ' @ ' || u.sigla || ' = ' || g.nome as v from guarnicao g join modelo_guarnicao m on m.id = g.modelo_id join unidade u on u.id = g.unidade_id where m.nome like '%138' or m.nome like '%138 adaptada' order by 1")).rows.map((r) => r.v).sort();
    expect(lista).toEqual([
      'ABS 138 @ 1ª SB = ABS 138',
      'ABS 138 @ 2ª SB 138 = ABS 138',
      'ABT 138 @ 1ª SB = ABT 138',
      'Irmãs 138 @ 1ª SB = Irmãs 138',
      'Irmãs 138 @ 2ª SB 138 = Irmãs 138',
      'Só baixa 138 @ 2º GB = Só baixa 138',
      'Só empenho 138 @ 2º GB = Só empenho 138',
      'Só função padrão 138 @ 1ª SB = Só função padrão 138',
      'Só permuta 138 @ 1ª SB = Só permuta 138',
      'Só remoção 138 @ 1ª SB = Só remoção 138',
    ].sort());
    expect((await banco.query('select 1 from guarnicao g join modelo_guarnicao m on m.id = g.modelo_id where m.adapta_id is not null')).rows).toHaveLength(0);
    expect((await banco.query('select 1 from guarnicao where not ativa')).rows).toHaveLength(0);
  });

  it('nenhuma linha fica sem a guarnição onde há modelo, e nenhuma linha some', async () => {
    for (const t of TABELAS) {
      expect((await banco.query(`select 1 from ${t} where modelo_id is not null and guarnicao_id is null`)).rows, t).toHaveLength(0);
      expect(Number((await um<{ n: string }>(`select count(*) as n from ${t}`)).n), t).toBe(contagemAntes[t]);
    }
    expect((await banco.query('select 1 from permuta_item where (modelo_original_id is not null and guarnicao_original_id is null) or (modelo_depois_id is not null and guarnicao_depois_id is null)')).rows).toHaveLength(0);
    expect(Number((await um<{ n: string }>('select count(*) as n from permuta_item')).n)).toBe(contagemAntes.permuta_item);
    // a alocação sem modelo segue sem guarnição
    expect((await um<{ g: string | null }>('select guarnicao_id as g from alocacao where id = $1', [a.semModelo])).g).toBeNull();
  });

  it('o modelo adaptado cai na guarnição do modelo de origem: a meta e a alocação da 1ª SB são a mesma guarnição', async () => {
    const daSb1 = await guarnicao(m.abs, sb1);
    expect((await um<{ g: string }>('select guarnicao_id as g from meta_padrao_item where versao_id = $1 and modelo_id = $2', [metaPadraoSb1, m.abs])).g).toBe(daSb1);
    expect((await um<{ g: string }>('select guarnicao_id as g from meta_dia_item where meta_dia_id = $1', [metaDia])).g).toBe(daSb1);
    const aloc = await um<{ g: string; modelo: string }>('select guarnicao_id as g, modelo_id as modelo from alocacao where id = $1', [a.naAdaptada]);
    expect(aloc.g).toBe(daSb1);
    expect(aloc.modelo).toBe(m.absAdaptada); // a alocação continua com o modelo adaptado
    // a ABS da 2ª SB é outra guarnição
    const daSb2 = await guarnicao(m.abs, sb2);
    expect(daSb2).not.toBe(daSb1);
    expect((await um<{ g: string }>('select guarnicao_id as g from meta_padrao_item where versao_id = $1', [metaPadraoSb2])).g).toBe(daSb2);
    expect((await um<{ g: string }>('select guarnicao_id as g from alocacao where id = $1', [a.naAbsDaSb2])).g).toBe(daSb2);
  });

  it('o acúmulo e o retirado seguem a unidade da alocação; a função padrão e a remoção, a unidade delas', async () => {
    expect((await um<{ g: string }>('select guarnicao_id as g from alocacao_acumulo where alocacao_id = $1', [a.naAbt])).g).toBe(await guarnicao(m.abs, sb1));
    expect((await um<{ g: string }>('select guarnicao_id as g from alocacao_acumulo_retirado where alocacao_id = $1', [a.naAbt])).g).toBe(await guarnicao(m.abs, sb1));
    expect((await um<{ g: string }>('select guarnicao_id as g from funcao_padrao where modelo_id = $1', [m.soFuncaoPadrao])).g).toBe(await guarnicao(m.soFuncaoPadrao, sb1));
    expect((await um<{ g: string }>('select guarnicao_id as g from funcao_padrao_acumulo where modelo_id = $1', [m.abs])).g).toBe(await guarnicao(m.abs, sb1));
    expect((await um<{ g: string }>('select guarnicao_id as g from remocao where id = $1', [remocao])).g).toBe(await guarnicao(m.soRemocao, sb1));
  });

  it('a baixa e o empenho vão para a unidade que mais tinha o modelo alocado no dia; sem alocação, para a unidade dona do modelo', async () => {
    const daSb2 = await guarnicao(m.abs, sb2);
    expect((await um<{ g: string }>('select guarnicao_id as g from guarnicao_baixa where id = $1', [baixaDaAbs])).g).toBe(daSb2);
    // "a ABS da 2ª SB empenhada numa ocorrência da 1ª SB fica guarnição da 2ª SB"
    expect((await um<{ g: string }>('select guarnicao_id as g from ocorrencia_empenho where id = $1', [empenhoDaAbs])).g).toBe(daSb2);
    expect((await um<{ g: string }>('select guarnicao_id as g from guarnicao_baixa where id = $1', [baixaSo])).g).toBe(await guarnicao(m.soBaixa, gb));
    expect((await um<{ g: string }>('select guarnicao_id as g from ocorrencia_empenho where id = $1', [empenhoSo])).g).toBe(await guarnicao(m.soEmpenho, gb));
  });

  it('a baixa e o empenho de duas adaptações do mesmo modelo ficam cada um na guarnição da seção da adaptação (e não na da que tinha mais alocações do modelo de origem)', async () => {
    const daSb1 = await guarnicao(m.irmas, sb1);
    const daSb2 = await guarnicao(m.irmas, sb2);
    expect(daSb1).not.toBe(daSb2);
    const g = async (tabela: string, idDaLinha: string) => (await um<{ g: string }>(`select guarnicao_id as g from ${tabela} where id = $1`, [idDaLinha])).g;
    expect(await g('guarnicao_baixa', baixaDaIrmaNaSb1)).toBe(daSb1);
    expect(await g('guarnicao_baixa', baixaDaIrmaNaSb2)).toBe(daSb2);
    expect(await g('ocorrencia_empenho', empenhoDaIrmaNaSb1)).toBe(daSb1);
    expect(await g('ocorrencia_empenho', empenhoDaIrmaNaSb2)).toBe(daSb2);
  });

  it('a permuta entre seções: cada lado fica na guarnição da unidade da alocação dele, e não na da unidade da permuta', async () => {
    const itens = (await banco.query<{ o: string; d: string; mo: string }>('select guarnicao_original_id as o, guarnicao_depois_id as d, modelo_original_id as mo from permuta_item where permuta_id = $1', [permutaEntreSecoes])).rows;
    const naSb1 = itens.find((x) => x.mo === m.irmaNaSb1)!;
    const naSb2 = itens.find((x) => x.mo === m.irmaNaSb2)!;
    expect([naSb1.o, naSb1.d]).toEqual([await guarnicao(m.irmas, sb1), await guarnicao(m.irmas, sb1)]);
    expect([naSb2.o, naSb2.d]).toEqual([await guarnicao(m.irmas, sb2), await guarnicao(m.irmas, sb2)]);
    expect((await banco.query('select 1 from guarnicao where unidade_id = $1 and modelo_id = $2', [gb, m.irmas])).rows).toHaveLength(0);
  });

  it('os dois lados da permuta ganham a guarnição (a unidade da permuta); o lado sem modelo fica sem', async () => {
    const itens = (await banco.query<{ o: string | null; d: string | null; mo: string | null; md: string | null }>('select guarnicao_original_id as o, guarnicao_depois_id as d, modelo_original_id as mo, modelo_depois_id as md from permuta_item order by data, modelo_original_id nulls last')).rows;
    const primeiro = itens.find((x) => x.mo === m.absAdaptada)!;
    expect(primeiro.o).toBe(await guarnicao(m.abs, sb1));
    expect(primeiro.d).toBe(await guarnicao(m.abt, sb1));
    const segundo = itens.find((x) => x.mo === m.soPermuta)!;
    expect(segundo.o).toBe(await guarnicao(m.soPermuta, sb1));
    expect(segundo.d).toBeNull();
  });

  it('remocao.acumulos: cada acúmulo guarda também a guarnição (o modelo fica como estava, e o resto do elemento também)', async () => {
    const acumulos = (await um<{ acumulos: Record<string, unknown>[] }>('select acumulos from remocao where id = $1', [remocao])).acumulos;
    expect(acumulos).toEqual([
      { modeloId: m.absAdaptada, guarnicaoId: await guarnicao(m.abs, sb1), funcaoId: f.f2, extra: 'fica' },
      { modeloId: m.abt, guarnicaoId: await guarnicao(m.abt, sb1), funcaoId: f.f3 },
    ]);
  });
});

describe('a migração 0138: as restrições e os gatilhos', () => {
  it('a meta aceita duas guarnições do mesmo modelo, não a mesma duas vezes, e não a guarnição de outra unidade', async () => {
    const qcg = await inserir(banco, 'guarnicao', { modelo_id: m.abs, unidade_id: sb1, nome: 'ABS - QCG' });
    const versao = await inserir(banco, 'meta_padrao_versao', { unidade_id: sb1, desde: '2027-06-01' });
    await inserir(banco, 'meta_padrao_item', { versao_id: versao, modelo_id: m.abs, guarnicao_id: await guarnicao(m.abs, sb1), ordem: 1 });
    await inserir(banco, 'meta_padrao_item', { versao_id: versao, modelo_id: m.abs, guarnicao_id: qcg, ordem: 2 });
    await expect(inserir(banco, 'meta_padrao_item', { versao_id: versao, modelo_id: m.abs, guarnicao_id: qcg, ordem: 3 })).rejects.toMatchObject({ code: '23505' });
    // a guarnição da 2ª SB numa meta da 1ª SB: o modelo pode vir de cima, a guarnição não
    await expect(inserir(banco, 'meta_padrao_item', { versao_id: versao, modelo_id: m.abt, guarnicao_id: await guarnicao(m.abs, sb2), ordem: 4 })).rejects.toThrow(/A guarnição da meta tem de ser da unidade da meta|Este modelo não é o da guarnição/);
    const dia = await inserir(banco, 'meta_dia', { unidade_id: sb1, data: '2027-06-10' });
    await expect(inserir(banco, 'meta_dia_item', { meta_dia_id: dia, modelo_id: m.abs, guarnicao_id: await guarnicao(m.abs, sb2), ordem: 1 })).rejects.toThrow('A guarnição da meta tem de ser da unidade da meta.');
    await inserir(banco, 'meta_dia_item', { meta_dia_id: dia, modelo_id: m.abs, guarnicao_id: qcg, ordem: 1 });
    await banco.query('delete from meta_dia where id = $1', [dia]);
    await banco.query('delete from meta_padrao_versao where id = $1', [versao]);
    await banco.query('delete from guarnicao where id = $1', [qcg]);
  });

  it('o gatilho recusa a guarnição de outro modelo e aceita a de um modelo de que o da linha é adaptação', async () => {
    const daAbt = await guarnicao(m.abt, sb1);
    const daAbs = await guarnicao(m.abs, sb1);
    await expect(banco.query('update alocacao set guarnicao_id = $2 where id = $1', [a.naAbt, daAbs])).rejects.toThrow('Este modelo não é o da guarnição (nem uma adaptação dele).');
    await expect(banco.query('update alocacao set guarnicao_id = $2 where id = $1', [a.naAdaptada, daAbt])).rejects.toThrow('Este modelo não é o da guarnição (nem uma adaptação dele).');
    // a adaptação com a guarnição do modelo de origem: vale (é o caso da alocação do dia)
    await banco.query('update alocacao set guarnicao_id = $2 where id = $1', [a.naAdaptada, daAbs]);
  });

  it('o modelo e a guarnição andam juntos: guarnição sem modelo é recusada; modelo sem guarnição só passa pelo gatilho de transição', async () => {
    const militar6 = await militar('FIC138CHECK');
    await expect(inserir(banco, 'alocacao', { militar_id: militar6, escala_id: escala, servico_id: servico, turno_id: turno, data: '2027-03-01', origem: 'manual', unidade_id: sb1, guarnicao_id: await guarnicao(m.abt, sb1) })).rejects.toMatchObject({ code: '23514' });
    await banco.exec('alter table alocacao disable trigger zz_guarnicao_1_preenche');
    try {
      await expect(inserir(banco, 'alocacao', { militar_id: militar6, escala_id: escala, servico_id: servico, turno_id: turno, data: '2027-03-01', origem: 'manual', unidade_id: sb1, modelo_id: m.abt })).rejects.toMatchObject({ code: '23514' });
    } finally {
      await banco.exec('alter table alocacao enable trigger zz_guarnicao_1_preenche');
    }
  });

  it('a função padrão exige a guarnição (not null)', async () => {
    for (const t of ['funcao_padrao', 'funcao_padrao_acumulo']) {
      expect((await um<{ n: string }>("select is_nullable as n from information_schema.columns where table_name = $1 and column_name = 'guarnicao_id'", [t])).n).toBe('NO');
    }
  });

  it('a baixa aberta é uma por guarnição: duas guarnições do mesmo modelo podem estar baixadas, a mesma duas vezes não', async () => {
    const daSb1 = await guarnicao(m.abs, sb1);
    const daSb2 = await guarnicao(m.abs, sb2);
    expect((await um<{ g: string }>('select guarnicao_id as g from guarnicao_baixa where id = $1', [baixaDaAbs])).g).toBe(daSb2);
    const outra = await inserir(banco, 'guarnicao_baixa', { modelo_id: m.abs, guarnicao_id: daSb1, motivo: 'Outra guarnição do mesmo modelo' });
    await expect(inserir(banco, 'guarnicao_baixa', { modelo_id: m.abs, guarnicao_id: daSb1, motivo: 'A mesma guarnição' })).rejects.toMatchObject({ code: '23505' });
    await expect(inserir(banco, 'guarnicao_baixa', { modelo_id: m.abs, guarnicao_id: daSb2, motivo: 'A mesma guarnição de antes' })).rejects.toMatchObject({ code: '23505' });
    await banco.query('delete from guarnicao_baixa where id = $1', [outra]);
  });

  it('o acúmulo único passa a ser por guarnição: a mesma função em duas guarnições do mesmo modelo vale', async () => {
    const qcg = await inserir(banco, 'guarnicao', { modelo_id: m.abs, unidade_id: sb1, nome: 'ABS - QCG acúmulo' });
    const existente = await um<{ g: string }>('select guarnicao_id as g from alocacao_acumulo where alocacao_id = $1', [a.naAbt]);
    await expect(inserir(banco, 'alocacao_acumulo', { alocacao_id: a.naAbt, modelo_id: m.abs, guarnicao_id: existente.g, funcao_id: f.f2 })).rejects.toMatchObject({ code: '23505' });
    const novo = await inserir(banco, 'alocacao_acumulo', { alocacao_id: a.naAbt, modelo_id: m.abs, guarnicao_id: qcg, funcao_id: f.f2 });
    await banco.query('delete from alocacao_acumulo where id = $1', [novo]);
    await banco.query('delete from guarnicao where id = $1', [qcg]);
  });
});

describe('a migração 0138: o código de antes segue gravando (a migração é aditiva)', () => {
  it('a gravação sem a guarnição recebe a da unidade, nas onze tabelas', async () => {
    const daSb1Abs = await guarnicao(m.abs, sb1);
    const daSb1Abt = await guarnicao(m.abt, sb1);
    const novo = await militar('FIC138ANTIGO');
    const alocacao = await inserir(banco, 'alocacao', { militar_id: novo, escala_id: escala, servico_id: servico, turno_id: turno, data: '2027-03-02', origem: 'manual', unidade_id: sb1, modelo_id: m.abt, funcao_id: f.f1 });
    expect((await um<{ g: string }>('select guarnicao_id as g from alocacao where id = $1', [alocacao])).g).toBe(daSb1Abt);
    // sem a unidade na linha (o gatilho da alocação a preenche pela escala): a escala é do 2º GB, e a guarnição da ABT é da 1ª SB: cria a do 2º GB
    const semUnidade = await inserir(banco, 'alocacao', { militar_id: await militar('FIC138SEMUN'), escala_id: escala, servico_id: servico, turno_id: turno, data: '2027-03-02', origem: 'manual', modelo_id: m.abt, funcao_id: f.f1 });
    expect((await um<{ unidade: string; g: string }>('select unidade_id as unidade, guarnicao_id as g from alocacao where id = $1', [semUnidade])).unidade).toBe(gb);
    const acumulo = await inserir(banco, 'alocacao_acumulo', { alocacao_id: alocacao, modelo_id: m.abs, funcao_id: f.f2 });
    expect((await um<{ g: string }>('select guarnicao_id as g from alocacao_acumulo where id = $1', [acumulo])).g).toBe(daSb1Abs);
    // o que o código de antes faz ao remover o acúmulo: copia para o retirado (sem a guarnição) e ignora o repetido
    await banco.query('insert into alocacao_acumulo_retirado (alocacao_id, modelo_id, funcao_id) select alocacao_id, modelo_id, funcao_id from alocacao_acumulo where id = $1 on conflict do nothing', [acumulo]);
    expect((await um<{ g: string }>('select guarnicao_id as g from alocacao_acumulo_retirado where alocacao_id = $1 and funcao_id = $2', [alocacao, f.f2])).g).toBe(daSb1Abs);
    const remocaoNova = await inserir(banco, 'remocao', { militar_id: novo, escala_id: escala, servico_id: servico, turno_id: turno, data: '2027-03-03', unidade_id: sb1, modelo_id: m.abt, funcao_id: f.f1 });
    expect((await um<{ g: string }>('select guarnicao_id as g from remocao where id = $1', [remocaoNova])).g).toBe(daSb1Abt);
    const padrao = await inserir(banco, 'funcao_padrao', { escala_id: escala, unidade_id: sb1, mes: '2027-03-01', militar_id: novo, modelo_id: m.abt, funcao_id: f.f1 });
    expect((await um<{ g: string }>('select guarnicao_id as g from funcao_padrao where id = $1', [padrao])).g).toBe(daSb1Abt);
    await inserir(banco, 'funcao_padrao_acumulo', { escala_id: escala, unidade_id: sb1, mes: '2027-03-01', militar_id: novo, modelo_id: m.abs, funcao_id: f.f2, ordem: 1 });
    expect((await um<{ g: string }>('select guarnicao_id as g from funcao_padrao_acumulo where militar_id = $1', [novo])).g).toBe(daSb1Abs);
    const versao = await inserir(banco, 'meta_padrao_versao', { unidade_id: sb1, desde: '2027-07-01' });
    const item = await inserir(banco, 'meta_padrao_item', { versao_id: versao, modelo_id: m.absAdaptada, ordem: 1 });
    expect((await um<{ g: string }>('select guarnicao_id as g from meta_padrao_item where id = $1', [item])).g).toBe(daSb1Abs);
    const dia = await inserir(banco, 'meta_dia', { unidade_id: sb1, data: '2027-07-10' });
    const itemDoDia = await inserir(banco, 'meta_dia_item', { meta_dia_id: dia, modelo_id: m.abt, ordem: 1 });
    expect((await um<{ g: string }>('select guarnicao_id as g from meta_dia_item where id = $1', [itemDoDia])).g).toBe(daSb1Abt);
    // a permuta: os dois lados, sem a guarnição
    await banco.transacao(async (tx) => {
      const permuta = (await tx.query<{ id: string }>("insert into permuta (mes, unidade_id, numero, ano, motivo, situacao, registrada_como) values ('2027-03-01', $1, 2, 2027, 'teste', 'autorizada', 'gestor') returning id", [sb1])).rows[0]!.id;
      await tx.query(
        `insert into permuta_item (permuta_id, militar_original_id, militar_novo_id, data, servico_id, turno_id, modelo_original_id, modelo_depois_id) values ($1, $2, $3, '2027-03-02', $6, $7, $4, $5), ($1, $3, $2, '2027-03-02', $6, $7, $5, $4)`,
        [permuta, novo, p.m1, m.abt, m.abs, servico, turno],
      );
      const itens = (await tx.query<{ o: string; d: string }>('select guarnicao_original_id as o, guarnicao_depois_id as d from permuta_item where permuta_id = $1 order by modelo_original_id', [permuta])).rows;
      expect(itens.map((x) => [x.o, x.d]).sort()).toEqual([[daSb1Abs, daSb1Abt], [daSb1Abt, daSb1Abs]].sort());
    });
    await banco.query('delete from meta_dia where id = $1', [dia]);
    await banco.query('delete from meta_padrao_versao where id = $1', [versao]);
  });

  it('a baixa e o empenho gravados sem a guarnição também vão para a unidade que tinha o modelo alocado no dia', async () => {
    const daSb2 = await guarnicao(m.abs, sb2);
    const baixa = await inserir(banco, 'guarnicao_baixa', { modelo_id: m.abs, motivo: 'Fechada, de antes', desde: '2027-02-04T13:00:00Z', voltou_em: '2027-02-04T14:00:00Z' });
    expect((await um<{ g: string }>('select guarnicao_id as g from guarnicao_baixa where id = $1', [baixa])).g).toBe(daSb2);
    const empenho = await inserir(banco, 'ocorrencia_empenho', { ocorrencia_id: ocorrenciaDaSb1Outra, modelo_id: m.abs, empenhada_em: '2027-02-04T17:00:00Z' });
    expect((await um<{ g: string }>('select guarnicao_id as g from ocorrencia_empenho where id = $1', [empenho])).g).toBe(daSb2);
    await banco.query('delete from ocorrencia_empenho where id = $1', [empenho]);
    await banco.query('delete from guarnicao_baixa where id = $1', [baixa]);
  });

  it('a permuta entre seções gravada sem a guarnição: cada lado recebe a da unidade da alocação dele, e a permuta não cria guarnição na unidade de cima', async () => {
    const antes = Number((await um<{ n: string }>('select count(*) as n from guarnicao where unidade_id = $1', [gb])).n);
    const [daAbtNaSb1, daAbsNaSb2] = [await guarnicao(m.abt, sb1), await guarnicao(m.abs, sb2)];
    await banco.transacao(async (tx) => {
      const permuta = (await tx.query<{ id: string }>("insert into permuta (mes, unidade_id, numero, ano, motivo, situacao, registrada_como) values ('2027-02-01', $1, 4, 2027, 'entre seções', 'autorizada', 'gestor') returning id", [gb])).rows[0]!.id;
      await tx.query(
        `insert into permuta_item (permuta_id, alocacao_id, militar_original_id, militar_novo_id, data, servico_id, turno_id, modelo_original_id, modelo_depois_id)
          values ($1, $2, $3, $4, '2027-02-03', $7, $8, $5, $5), ($1, $6, $4, $3, '2027-02-04', $7, $8, $9, $9)`,
        [permuta, a.naAbt, p.m2, p.m3, m.abt, a.naAbsDaSb2, servico, turno, m.abs],
      );
      const itens = (await tx.query<{ o: string; mo: string }>('select guarnicao_original_id as o, modelo_original_id as mo from permuta_item where permuta_id = $1', [permuta])).rows;
      expect(itens.find((x) => x.mo === m.abt)!.o).toBe(daAbtNaSb1);
      expect(itens.find((x) => x.mo === m.abs)!.o).toBe(daAbsNaSb2);
    });
    expect(Number((await um<{ n: string }>('select count(*) as n from guarnicao where unidade_id = $1', [gb])).n)).toBe(antes);
  });

  it('o código de antes que tira a vaga (modelo e função nulos) tira também a guarnição: voltar ao turno e a remoção de uma linha sem vaga', async () => {
    const novo = await militar('FIC138VOLTAR');
    const alocacao = await inserir(banco, 'alocacao', { militar_id: novo, escala_id: escala, servico_id: servico, turno_id: turno, data: '2027-03-07', origem: 'manual', unidade_id: sb1, modelo_id: m.abt, funcao_id: f.f1 });
    expect((await um<{ g: string | null }>('select guarnicao_id as g from alocacao where id = $1', [alocacao])).g).not.toBeNull();
    await banco.query('update alocacao set modelo_id = null, funcao_id = null where id = $1', [alocacao]);
    expect((await um<{ m: string | null; g: string | null }>('select modelo_id as m, guarnicao_id as g from alocacao where id = $1', [alocacao]))).toEqual({ m: null, g: null });
    // a remoção que se refaz no mesmo dia (on conflict do update) para uma vaga sem modelo
    await banco.query(
      `insert into remocao (militar_id, escala_id, unidade_id, servico_id, turno_id, data, modelo_id, funcao_id) values ($1, $2, $3, $4, $5, '2027-03-08', $6, $7)
         on conflict (militar_id, data, servico_id, turno_id) do update set modelo_id = excluded.modelo_id, funcao_id = excluded.funcao_id`,
      [novo, escala, sb1, servico, turno, m.abt, f.f1],
    );
    await banco.query(
      `insert into remocao (militar_id, escala_id, unidade_id, servico_id, turno_id, data, modelo_id, funcao_id) values ($1, $2, $3, $4, $5, '2027-03-08', null, null)
         on conflict (militar_id, data, servico_id, turno_id) do update set modelo_id = excluded.modelo_id, funcao_id = excluded.funcao_id`,
      [novo, escala, sb1, servico, turno],
    );
    expect((await um<{ m: string | null; g: string | null }>("select modelo_id as m, guarnicao_id as g from remocao where militar_id = $1 and data = '2027-03-08'", [novo]))).toEqual({ m: null, g: null });
  });

  it('o modelo que muda numa linha que já tinha guarnição recebe a guarnição do modelo novo (e uma adaptação do mesmo modelo não muda a guarnição)', async () => {
    const daAbt = await guarnicao(m.abt, sb1);
    const daAbs = await guarnicao(m.abs, sb1);
    const aloc = (await um<{ id: string }>("select id from alocacao where data = '2027-03-02' and unidade_id = $1 and modelo_id = $2 limit 1", [sb1, m.abt])).id;
    await banco.query('update alocacao set modelo_id = $2 where id = $1', [aloc, m.abs]);
    expect((await um<{ g: string }>('select guarnicao_id as g from alocacao where id = $1', [aloc])).g).toBe(daAbs);
    await banco.query('update alocacao set modelo_id = $2 where id = $1', [aloc, m.absAdaptada]);
    expect((await um<{ g: string }>('select guarnicao_id as g from alocacao where id = $1', [aloc])).g).toBe(daAbs);
    await banco.query('update alocacao set modelo_id = $2 where id = $1', [aloc, m.abt]);
    expect((await um<{ g: string }>('select guarnicao_id as g from alocacao where id = $1', [aloc])).g).toBe(daAbt);
  });

  it('com duas guarnições ativas do modelo na unidade, a gravação sem a guarnição é recusada, com a frase de escolher; desativando uma, volta a valer', async () => {
    const qcg = await inserir(banco, 'guarnicao', { modelo_id: m.abs, unidade_id: sb1, nome: 'ABS - QCG dupla' });
    const novo = await militar('FIC138DUPLA');
    await expect(inserir(banco, 'alocacao', { militar_id: novo, escala_id: escala, servico_id: servico, turno_id: turno, data: '2027-03-04', origem: 'manual', unidade_id: sb1, modelo_id: m.abs, funcao_id: f.f1 })).rejects.toThrow('Este modelo tem mais de uma guarnição na unidade: escolha qual.');
    // a escolhida vale
    await inserir(banco, 'alocacao', { militar_id: novo, escala_id: escala, servico_id: servico, turno_id: turno, data: '2027-03-04', origem: 'manual', unidade_id: sb1, modelo_id: m.abs, guarnicao_id: qcg, funcao_id: f.f1 });
    await banco.query('update guarnicao set ativa = false where id = $1', [qcg]);
    await inserir(banco, 'alocacao', { militar_id: await militar('FIC138VOLTA'), escala_id: escala, servico_id: servico, turno_id: turno, data: '2027-03-05', origem: 'manual', unidade_id: sb1, modelo_id: m.abs, funcao_id: f.f1 });
    await banco.query('delete from alocacao where militar_id = $1', [novo]);
    await banco.query('delete from guarnicao where id = $1', [qcg]);
  });

  it('o nome do modelo tomado por uma guarnição desativada: a nova leva o próximo número', async () => {
    const antiga = await guarnicao(m.soBaixa, gb);
    await banco.query('update guarnicao set ativa = false where id = $1', [antiga]);
    const nova = await inserir(banco, 'guarnicao_baixa', { modelo_id: m.soBaixa, motivo: 'Depois de desativar' });
    expect((await um<{ nome: string; ativa: boolean }>('select g.nome, g.ativa from guarnicao_baixa b join guarnicao g on g.id = b.guarnicao_id where b.id = $1', [nova])).nome).toBe('Só baixa 138 2');
    await banco.query('delete from guarnicao_baixa where id = $1', [nova]);
    // desativada de novo: a terceira leva o 3
    const segunda = await guarnicao(m.soBaixa, gb);
    expect(segunda).toBe(antiga);
    await banco.query('update guarnicao set ativa = false where modelo_id = $1 and unidade_id = $2', [m.soBaixa, gb]);
    const outra = await inserir(banco, 'guarnicao_baixa', { modelo_id: m.soBaixa, motivo: 'Terceira' });
    expect((await um<{ nome: string }>('select g.nome from guarnicao_baixa b join guarnicao g on g.id = b.guarnicao_id where b.id = $1', [outra])).nome).toBe('Só baixa 138 3');
    await banco.query('delete from guarnicao_baixa where id = $1', [outra]);
    await banco.query('update guarnicao set ativa = true where id = $1', [antiga]);
  });
});

describe('a migração 0138: o nome do modelo e as guarnições', () => {
  it('o modelo renomeado leva as guarnições de nome automático; a que o usuário nomeou fica', async () => {
    const primeira = await guarnicao(m.abt, sb1);
    const segunda = await inserir(banco, 'guarnicao', { modelo_id: m.abt, unidade_id: sb1, nome: 'ABT 138 2' });
    const doUsuario = await inserir(banco, 'guarnicao', { modelo_id: m.abt, unidade_id: sb1, nome: 'ABT - SEDE' });
    await banco.query("update modelo_guarnicao set nome = 'ABT 138 renomeado' where id = $1", [m.abt]);
    const nomes = async (ids: string[]) => (await banco.query<{ nome: string }>('select nome from guarnicao where id = any($1::uuid[]) order by id', [ids])).rows.map((r) => r.nome);
    const porId = Object.fromEntries((await banco.query<{ id: string; nome: string }>('select id, nome from guarnicao where id = any($1::uuid[])', [[primeira, segunda, doUsuario]])).rows.map((r) => [r.id, r.nome]));
    expect(porId[primeira]).toBe('ABT 138 renomeado');
    expect(porId[segunda]).toBe('ABT 138 renomeado 2');
    expect(porId[doUsuario]).toBe('ABT - SEDE');
    expect(await nomes([primeira])).toHaveLength(1);
    // o nome volta: as automáticas também
    await banco.query("update modelo_guarnicao set nome = 'ABT 138' where id = $1", [m.abt]);
    const volta = Object.fromEntries((await banco.query<{ id: string; nome: string }>('select id, nome from guarnicao where id = any($1::uuid[])', [[primeira, segunda, doUsuario]])).rows.map((r) => [r.id, r.nome]));
    expect(volta).toEqual({ [primeira]: 'ABT 138', [segunda]: 'ABT 138 2', [doUsuario]: 'ABT - SEDE' });
    await banco.query('delete from guarnicao where id = any($1::uuid[])', [[segunda, doUsuario]]);
  });

  it('o nome de automática que o renomear faria colidir com o de outra guarnição não é trocado (e o renomear do modelo não falha)', async () => {
    const primeira = await guarnicao(m.abt, sb1);
    const colide = await inserir(banco, 'guarnicao', { modelo_id: m.abt, unidade_id: sb1, nome: 'ABT 138 novo' });
    await banco.query("update modelo_guarnicao set nome = 'ABT 138 novo' where id = $1", [m.abt]);
    expect((await um<{ nome: string }>('select nome from guarnicao where id = $1', [primeira])).nome).toBe('ABT 138');
    await banco.query("update modelo_guarnicao set nome = 'ABT 138' where id = $1", [m.abt]);
    await banco.query('delete from guarnicao where id = $1', [colide]);
  });
});

describe('a migração 0138: a auditoria e o espelho', () => {
  it('a auditoria da guarnição e da baixa acha a unidade pela guarnição (a do modelo pode ser de cima)', async () => {
    const nova = await inserir(banco, 'guarnicao', { modelo_id: m.abs, unidade_id: sb2, nome: 'ABS auditada' });
    expect((await um<{ unidade_id: string }>("select unidade_id from auditoria where tabela = 'guarnicao' and registro_id = $1 and acao = 'insert'", [nova])).unidade_id).toBe(sb2);
    const baixa = await inserir(banco, 'guarnicao_baixa', { modelo_id: m.abs, guarnicao_id: nova, motivo: 'Auditada' });
    // o modelo é do 2º GB, a guarnição é da 2ª SB: a auditoria grava a da guarnição
    expect((await um<{ unidade_id: string }>("select unidade_id from auditoria where tabela = 'guarnicao_baixa' and registro_id = $1 and acao = 'insert'", [baixa])).unidade_id).toBe(sb2);
    await banco.query('delete from guarnicao_baixa where id = $1', [baixa]);
    await banco.query('delete from guarnicao where id = $1', [nova]);
  });

  it('o preenchimento não inundou a auditoria: nenhuma linha de "update" que só pôs a guarnição onde não havia', async () => {
    const n = await um<{ n: string }>(
      `select count(*) as n from auditoria where acao = 'update' and (antes ->> 'guarnicao_id') is null and (depois ->> 'guarnicao_id') is not null
         and tabela in ('meta_padrao_item', 'meta_dia_item', 'alocacao', 'alocacao_acumulo', 'alocacao_acumulo_retirado', 'remocao', 'funcao_padrao', 'funcao_padrao_acumulo', 'guarnicao_baixa', 'ocorrencia_empenho', 'permuta_item')`,
    );
    expect(Number(n.n)).toBe(0);
  });

  it('o espelho do Laboratório recebe a mesma migração: a tabela, as colunas, as funções e os gatilhos, com a estrutura do real', async () => {
    const b = await bancoComEspelho();
    try {
      const tabelas = (await b.query<{ t: string }>('select tablename as t from pg_tables where schemaname = $1 order by 1', [SCHEMA_ESPELHO])).rows.map((r) => r.t);
      expect(tabelas).toContain('guarnicao');
      const funcoes = (await b.query<{ f: string }>('select p.proname as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = $1 and p.proname in ($2, $3, $4) order by 1', [SCHEMA_ESPELHO, 'preencher_guarnicao', 'guarnicao_da_unidade', 'cadeia_do_modelo'])).rows.map((r) => r.f);
      expect(funcoes).toEqual(['cadeia_do_modelo', 'guarnicao_da_unidade', 'preencher_guarnicao']);
      expect(await estruturaDoSchema(b, SCHEMA_ESPELHO)).toEqual(await estruturaDoSchema(b, 'public'));
    } finally {
      await b.fechar();
    }
  }, 180000);
});
