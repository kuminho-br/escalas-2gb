import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco, Consulta } from '../src/banco/banco.ts';
import { argumentosDasFusoes, fundirNaTransacao, fundirNoBanco, gravarFusoes } from '../src/heranca/executar.ts';
import { foraDaComposicao } from '../src/heranca/fora-da-composicao.ts';
import { executarFusoes, lerDecisoes, planejarFusoes, type Decisoes, type Plano } from '../src/heranca/fusoes.ts';
import { relatorioDasFusoes } from '../src/heranca/relatorio-das-fusoes.ts';
import { hojeRecife } from '../src/datas.ts';
import { bancoComEspelho } from './apoio-api.ts';
import { bancoDeTeste, inserir } from './banco-teste.ts';

// 6.301 (etapas 3 e 4 da herança): o plano das fusões e a execução. Árvore fictícia sobre a carga base: CBMPE (raiz) > 2º GB > 1ª SB, 2ª SB, 3ª SB e 5ª SB; e a DIM, de outro ramo.
// Nomes e matrículas fictícios (100xxxx).
let banco: Banco;
let raiz: string, gb: string, sb1: string, sb2: string, sb3: string, sb5: string, spe: string;
let militar: string;
const bancos: Banco[] = [];
const id = async (sql: string, p: unknown[] = []) => (await banco.query<{ id: string }>(sql, p)).rows[0]!.id;
const servico = (unidade: string, nome: string, tipo: string, extra: Record<string, unknown> = {}) => inserir(banco, 'servico', { unidade_id: unidade, nome, tipo, cor: '#2F8F5B', ...extra });
const turno = (servicoId: string, letra: string, inicio: string, fim: string) => inserir(banco, 'turno', { servico_id: servicoId, letra, inicio, fim });
const escala = (unidade: string, nome: string, extra: Record<string, unknown> = {}) => inserir(banco, 'escala', { unidade_id: unidade, nome, titulo: nome.toUpperCase(), militares_doc: 'todos', dias_doc: 'todos', ...extra });
const guarnicao = (unidade: string, nome: string, extra: Record<string, unknown> = {}) => inserir(banco, 'guarnicao', { unidade_id: unidade, nome, ...extra });
const funcao = (unidade: string, nome: string) => inserir(banco, 'funcao', { unidade_id: unidade, nome });
const versaoDaGuarnicao = (guarnicaoId: string, desde = '2026-11-01') => inserir(banco, 'guarnicao_versao', { guarnicao_id: guarnicaoId, vigencia_desde: desde, ativa: true });
const compor = (versao: string, funcaoId: string) => inserir(banco, 'composicao', { guarnicao_versao_id: versao, funcao_id: funcaoId, minimo: 1, ordem: 1 });
/** o vínculo da escala com um serviço e com uma guarnição (a versão de vínculos desde 2026-11) */
const vincular = async (escalaId: string, servicoId: string | null, guarnicaoId: string | null, ordem = 1) => {
  if (servicoId) await banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, $3)', [escalaId, servicoId, ordem]);
  if (guarnicaoId) {
    const versao = (await banco.query<{ id: string }>('select id from escala_vinculo_versao where escala_id = $1', [escalaId])).rows[0]?.id ?? (await inserir(banco, 'escala_vinculo_versao', { escala_id: escalaId, vigencia_desde: '2026-11-01' }));
    await inserir(banco, 'escala_guarnicao', { versao_id: versao, guarnicao_id: guarnicaoId, inicio: '08:00', fim: '20:00' });
  }
};
const alocar = (escalaId: string, unidade: string, servicoId: string, turnoId: string, dia: string, guarnicaoId: string | null = null, funcaoId: string | null = null) =>
  inserir(banco, 'alocacao', { militar_id: militar, escala_id: escalaId, unidade_id: unidade, servico_id: servicoId, turno_id: turnoId, data: dia, guarnicao_id: guarnicaoId, funcao_id: funcaoId, origem: 'manual' });
const conta = async (tabela: string, where = 'true', p: unknown[] = []) => (await banco.query<{ n: number }>(`select count(*)::int as n from ${tabela} where ${where}`, p)).rows[0]!.n;

// o que o teste confere depois
const ids: Record<string, string> = {};

const SEM_DECISAO: Decisoes = { mantem: [] };
const DECISOES: Decisoes = {
  mantem: [
    { cadastro: 'guarnicao', unidade: '1ª SB', nome: 'Apoio', novoNome: 'Apoio SB1T/GBT' },
    { cadastro: 'guarnicao', unidade: '2ª SB', nome: 'Apoio' },
    { cadastro: 'escala', unidade: '1ª SB', nome: 'Ordinário', novoNome: 'Ordinário 1ªSB/2ºGB' },
  ],
};

/** Roda `fn` numa transação que no fim é desfeita: o banco de teste volta ao que era para o teste seguinte. */
class Desfazer extends Error {}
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
const planejar = (d: Decisoes = SEM_DECISAO) => planejarFusoes(banco, d);
/** Planeja e executa dentro da transação que será desfeita; `ver` olha o resultado ainda dentro dela. */
const executar = <T>(ver: (r: { plano: Plano; exec: Awaited<ReturnType<typeof executarFusoes>>; c: Consulta }) => Promise<T>, d: Decisoes = DECISOES) =>
  simular(async (c) => {
    const plano = await planejarFusoes(c, d);
    const exec = await executarFusoes(c, plano);
    return ver({ plano, exec, c });
  });
const nomes = (p: Plano, cadastro: string) => p.fusoes.filter((f) => f.cadastro === cadastro).map((f) => `${f.de.nome}@${f.de.unidade}→${f.para.nome}@${f.para.unidade}:${f.motivo}`);

/** Monta a árvore e os itens no banco novo e o deixa como o `banco` do arquivo (os ids de `ids` passam a ser os dele). */
async function montar(): Promise<void> {
  banco = await bancoDeTeste();
  bancos.push(banco);
  raiz = await id('select id from unidade where mae_id is null');
  gb = await id("select id from unidade where sigla = '2º GB'");
  sb1 = await id("select id from unidade where sigla = '1ª SB' and mae_id = $1", [gb]);
  sb2 = await id("select id from unidade where sigla = '2ª SB' and mae_id = $1", [gb]);
  sb3 = await id("select id from unidade where sigla = '3ª SB' and mae_id = $1", [gb]);
  sb5 = await id("select id from unidade where sigla = '5ª SB' and mae_id = $1", [gb]);
  // um ramo à parte (DIM > SPD > SPE), mais fundo que o 2º GB, para o item sozinho na linha dele
  const spd = await inserir(banco, 'unidade', { mae_id: await id("select id from unidade where sigla = 'DIM'"), sigla: 'SPD', nome: 'Seção de teste D', tipo: 'secao', desde: '2026-01-01' });
  spe = await inserir(banco, 'unidade', { mae_id: spd, sigla: 'SPE', nome: 'Seção de teste E', tipo: 'secao', desde: '2026-01-01' });
  const sd = await id("select id from posto_grad where sigla = 'SD'");
  militar = await inserir(banco, 'militar', { matricula: '100301-1', posto_grad_id: sd, nome_guerra: 'FUNDE', de_teste: true, voluntario_pjes: true });

  // --- serviços: o Saldo e o JES fixos na raiz; as cópias do Saldo na 1ª SB (igual) e na 5ª SB (turno B com outro horário); a cópia do JES na 2ª SB (com cota do mesmo mês que a da raiz)
  const saldo = await servico(raiz, 'Saldo', 'ordinario');
  const saldoA = await turno(saldo, 'A', '08:00', '20:00');
  const saldoB = await turno(saldo, 'B', '20:00', '08:00');
  const jes = await servico(raiz, 'JES', 'pjes');
  await turno(jes, 'A', '08:00', '20:00');
  const saldo1 = await servico(sb1, 'Saldo', 'ordinario');
  const saldo1A = await turno(saldo1, 'A', '08:00', '20:00');
  await turno(saldo1, 'B', '20:00', '08:00');
  const saldo5 = await servico(sb5, 'Saldo', 'ordinario');
  await turno(saldo5, 'A', '08:00', '20:00');
  await turno(saldo5, 'B', '19:00', '07:00');
  const jes2 = await servico(sb2, 'JES', 'pjes');
  await turno(jes2, 'A', '08:00', '20:00');
  await inserir(banco, 'cota', { mes: '2027-01-01', unidade_id: sb2, servico_id: jes2, quantidade: 3, prioridade: 1 });
  await inserir(banco, 'cota', { mes: '2027-01-01', unidade_id: sb2, servico_id: jes, quantidade: 4, prioridade: 1 });
  const bioma = await servico(gb, 'Bioma', 'diaria');
  const biomaA = await turno(bioma, 'A', '08:00', '20:00');
  const praia = await servico(sb3, 'Praia', 'diaria');
  await turno(praia, 'A', '08:00', '20:00');
  Object.assign(ids, { saldo, saldoA, saldoB, jes, saldo1, saldo1A, saldo5, jes2, bioma, biomaA, praia });

  // --- funções: "Socorrista" na raiz e "SOCORRISTA" na 2ª SB
  const socorrista = await funcao(raiz, 'Socorrista');
  const socorrista2 = await funcao(sb2, 'SOCORRISTA');
  const chefe = await funcao(raiz, 'Chefe');
  Object.assign(ids, { socorrista, socorrista2, chefe });

  // --- guarnições: Resgate (2º GB e 1ª SB), Apoio (raiz, 1ª SB e a adaptada da 2ª SB), Incêndio (2º GB, 2ª SB e, sozinha, na DIM)
  const resgateGb = await guarnicao(gb, 'Resgate');
  const resgate1 = await guarnicao(sb1, 'Resgate');
  const vResgateGb = await versaoDaGuarnicao(resgateGb);
  const vResgate1 = await versaoDaGuarnicao(resgate1);
  await compor(vResgateGb, chefe);
  await compor(vResgate1, socorrista);
  await compor(vResgate1, socorrista2);
  const patrulha = await guarnicao(raiz, 'Patrulha');
  const vPatrulha = await versaoDaGuarnicao(patrulha);
  await compor(vPatrulha, socorrista);
  await compor(vPatrulha, socorrista2);
  const apoio = await guarnicao(raiz, 'Apoio');
  const apoio1 = await guarnicao(sb1, 'Apoio');
  const apoio2 = await guarnicao(sb2, 'Apoio', { adapta_id: apoio, adaptacao_desde: '2027-01-01' });
  const incendioGb = await guarnicao(gb, 'Incêndio');
  const incendio2 = await guarnicao(sb2, 'Incêndio');
  const incendioSpe = await guarnicao(spe, 'Incêndio');
  Object.assign(ids, { resgateGb, resgate1, apoio, apoio1, apoio2, incendioGb, incendio2, incendioSpe, vPatrulha, vResgateGb, vResgate1 });

  // --- escalas: "Ordinário" na raiz e na 1ª SB (a que fica própria), "Plantão" na 1ª SB (tem o Saldo da raiz e a cópia do Saldo da 1ª SB), "PE" no 2º GB e na 3ª SB
  const ordinario = await escala(raiz, 'Ordinário');
  const ordinario1 = await escala(sb1, 'Ordinário');
  await vincular(ordinario1, saldo1, apoio1);
  await vincular(ordinario, saldo, null);
  const plantao = await escala(sb1, 'Plantão');
  await vincular(plantao, saldo, null, 1);
  await vincular(plantao, saldo1, null, 2);
  const peGb = await escala(gb, 'PE');
  await vincular(peGb, bioma, resgateGb);
  const pe3 = await escala(sb3, 'PE');
  await vincular(pe3, praia, incendioGb, 1);
  await vincular(pe3, bioma, null, 2);
  Object.assign(ids, { ordinario, ordinario1, plantao, peGb, pe3 });

  // --- o que está preso: alocações do Saldo da 1ª SB (no Plantão), alocações da PE da 3ª SB, funções padrão com acúmulo na PE da 3ª SB, um estado do mês
  await alocar(plantao, sb1, saldo1, saldo1A, '2027-01-05');
  await alocar(plantao, sb1, saldo1, saldo1A, '2027-01-06');
  // numa escala em que só a cópia do Saldo está vinculada (o vínculo precisa mudar antes da alocação, por causa do gatilho da alocação)
  await alocar(ordinario1, sb1, saldo1, saldo1A, '2027-01-12');
  await alocar(pe3, sb3, bioma, biomaA, '2027-01-07');
  await inserir(banco, 'funcao_padrao', { escala_id: pe3, unidade_id: sb3, mes: '2027-01-01', militar_id: militar, guarnicao_id: incendioGb, funcao_id: chefe });
  await inserir(banco, 'funcao_padrao_acumulo', { escala_id: pe3, unidade_id: sb3, mes: '2027-01-01', militar_id: militar, guarnicao_id: incendioGb, funcao_id: socorrista, ordem: 1 });
  await inserir(banco, 'escala_estado', { escala_id: pe3, unidade_id: sb3, mes: '2027-01-01', estado: 'previa' });
}
beforeAll(montar, 180000);
afterAll(async () => {
  for (const b of bancos) await b.fechar();
});

describe('lerDecisoes', () => {
  it('confere o formato e recusa o que está errado', () => {
    expect(lerDecisoes({ mantem: [{ cadastro: 'escala', unidade: ' X ', nome: ' Y ', novoNome: 'Z' }] })).toEqual({ mantem: [{ cadastro: 'escala', unidade: 'X', nome: 'Y', novoNome: 'Z' }] });
    expect(() => lerDecisoes({})).toThrow(/mantem/);
    expect(() => lerDecisoes({ mantem: [{ cadastro: 'equipe', unidade: 'X', nome: 'Y' }] })).toThrow(/cadastro/);
    expect(() => lerDecisoes({ mantem: [{ cadastro: 'escala', unidade: 'X', nome: '' }] })).toThrow(/nome/);
    expect(() => lerDecisoes({ mantem: [{ cadastro: 'escala', unidade: 'X', nome: 'Y', novoNome: ' ' }] })).toThrow(/novoNome/);
  });
});

describe('planejarFusoes', () => {
  it('copiasDoFixo: a cópia do Saldo e a do JES se juntam às do CBMPE, com o motivo certo', async () => {
    const p = await planejar();
    expect(nomes(p, 'servico').filter((n) => n.includes('copia_do_fixo'))).toEqual([
      expect.stringMatching(/^Saldo@.*1ª SB.*→Saldo@CBMPE:copia_do_fixo$/),
      expect.stringMatching(/^JES@.*2ª SB.*→JES@CBMPE:copia_do_fixo$/),
      expect.stringMatching(/^Saldo@.*5ª SB.*→Saldo@CBMPE:copia_do_fixo$/),
    ]);
  });

  it('resgateSobe: a guarnição da 1ª SB se junta à do 2º GB, e a do 2º GB (a que sobra) passa para o CBMPE por posse', async () => {
    const p = await planejar();
    expect(nomes(p, 'guarnicao').filter((n) => n.startsWith('Resgate'))).toEqual([expect.stringMatching(/^Resgate@1ª SB.*→Resgate@2º GB.*:nome_repetido$/)]);
    expect(p.posses.filter((x) => x.cadastro === 'guarnicao' && x.nome === 'Resgate')).toEqual([expect.objectContaining({ id: ids.resgateGb, de: expect.stringContaining('2º GB'), para: 'CBMPE' })]);
  });

  it('grafiaDeCima: o SOCORRISTA da 2ª SB se junta ao Socorrista do CBMPE, e quem sobra é o da raiz, com a grafia dele', async () => {
    const p = await planejar();
    expect(nomes(p, 'funcao')).toEqual([expect.stringMatching(/^SOCORRISTA@2ª SB→Socorrista@CBMPE:nome_repetido$/)]);
    expect(p.posses.some((x) => x.cadastro === 'funcao')).toBe(false);
  });

  it('subidaJuntaOIsolado: o Incêndio da SPE, sem repetir na linha dele, junta-se por causa da subida; os outros dois, por nome repetido', async () => {
    const p = await planejar();
    const m = nomes(p, 'guarnicao').filter((n) => n.startsWith('Incêndio'));
    expect(m).toHaveLength(2);
    expect(m.some((n) => /^Incêndio@2ª SB.*:nome_repetido$/.test(n))).toBe(true);
    expect(m.some((n) => /^Incêndio@SPE.*:subida$/.test(n))).toBe(true);
    expect(p.posses.filter((x) => x.cadastro === 'guarnicao' && x.nome === 'Incêndio')).toEqual([expect.objectContaining({ id: ids.incendioGb })]);
  });

  it('parteDaEscalaSobe: a PE do 2º GB (que sobra) sobe, e o Bioma dela, de baixo e sem igual no CBMPE, vira só posse; a PE da 3ª SB se junta à do 2º GB', async () => {
    const p = await planejar(DECISOES);
    expect(nomes(p, 'escala')).toEqual([expect.stringMatching(/^PE@3ª SB.*→PE@2º GB.*:nome_repetido$/)]);
    expect(p.posses.filter((x) => x.cadastro === 'escala').map((x) => x.id)).toEqual([ids.peGb]);
    expect(p.posses.filter((x) => x.cadastro === 'servico').map((x) => x.nome)).toEqual(['Bioma']);
    // o Resgate do vínculo da PE do 2º GB já sobe como grupo; a Praia e o Incêndio da PE fundida (3ª SB) não sobem
    expect(p.posses.some((x) => x.nome === 'Praia')).toBe(false);
  });

  it('mantemRenomeia: a guarnição Apoio da 1ª SB e a adaptada da 2ª SB não se fundem; a primeira é renomeada, a segunda fica como está, e a escala Ordinário da 1ª SB também', async () => {
    const p = await planejar(DECISOES);
    expect(p.fusoes.some((f) => f.de.nome === 'Apoio')).toBe(false);
    expect(p.renomeios).toEqual([
      expect.objectContaining({ cadastro: 'escala', id: ids.ordinario1, de: 'Ordinário', para: 'Ordinário 1ªSB/2ºGB' }),
      expect.objectContaining({ cadastro: 'guarnicao', id: ids.apoio1, de: 'Apoio', para: 'Apoio SB1T/GBT' }),
    ]);
    expect(p.naoAchados).toEqual([]);
    // sem as decisões, o Apoio e o Ordinário se juntam como quaisquer outros
    const sem = await planejar(SEM_DECISAO);
    expect(sem.fusoes.filter((f) => f.de.nome === 'Apoio')).toHaveLength(2);
    expect(sem.fusoes.some((f) => f.de.nome === 'Ordinário')).toBe(true);
  });

  it('mantemRenomeia: se o nome novo ainda se repete na linha, vira "Nome + rótulo da lotação" sem espaço dentro do rótulo', async () => {
    const p = await planejar({ mantem: [{ cadastro: 'guarnicao', unidade: '1ª SB', nome: 'Apoio', novoNome: 'Apoio' }] });
    expect(p.renomeios).toEqual([expect.objectContaining({ id: ids.apoio1, para: expect.stringMatching(/^Apoio 1ªSB\/2ºGB$/) })]);
  });

  it('naoAchado: um mantem com nome inexistente (ou unidade que não tem o item) vai para a lista', async () => {
    const inexistente: Decisoes['mantem'][number] = { cadastro: 'servico', unidade: '1ª SB', nome: 'Não existe' };
    const outraUnidade: Decisoes['mantem'][number] = { cadastro: 'guarnicao', unidade: '3ª SB', nome: 'Apoio' };
    const p = await planejar({ mantem: [inexistente, outraUnidade] });
    expect(p.naoAchados).toEqual([inexistente, outraUnidade]);
  });
});

describe('executarFusoes: o que muda no banco', () => {
  it('alocacoesReapontadas: as alocações da cópia do Saldo passam ao Saldo da raiz, pelo turno de mesma letra, e a cópia some', async () => {
    await executar(async ({ c, exec }) => {
      expect(exec.recusas.filter((r) => /Saldo.*1ª SB/.test(r.item))).toEqual([]);
      const linhas = (await c.query<{ servico_id: string; turno_id: string }>('select servico_id, turno_id from alocacao where escala_id = $1 order by data', [ids.plantao])).rows;
      expect(linhas).toEqual([
        { servico_id: ids.saldo, turno_id: ids.saldoA },
        { servico_id: ids.saldo, turno_id: ids.saldoA },
      ]);
      expect((await c.query('select 1 from servico where id = $1', [ids.saldo1])).rows).toHaveLength(0);
      expect((await c.query('select 1 from turno where servico_id = $1', [ids.saldo1])).rows).toHaveLength(0);
      expect(exec.reapontados).toContainEqual({ cadastro: 'servico', tabela: 'alocacao', registros: 3 });
      expect((await c.query<{ servico_id: string }>("select servico_id from alocacao where data = '2027-01-12'")).rows).toEqual([{ servico_id: ids.saldo }]);
    });
  });

  it('vinculoRepetidoApagado: o Plantão tinha o Saldo da raiz e a cópia dele; fica uma linha só, e a contagem aparece em "apagados"', async () => {
    await executar(async ({ c, exec }) => {
      expect((await c.query<{ servico_id: string }>('select servico_id from escala_servico where escala_id = $1', [ids.plantao])).rows).toEqual([{ servico_id: ids.saldo }]);
      expect(exec.apagados).toContainEqual({ cadastro: 'servico', tabela: 'escala_servico', registros: 1 });
    });
  });

  it('escalaFundidaPerdeAConfiguracao: a PE da 3ª SB some; as alocações e as funções padrão vão para a PE do 2º GB; o relatório diz o que deixa de estar na escala', async () => {
    await executar(async ({ c, exec }) => {
      expect((await c.query('select 1 from escala where id = $1', [ids.pe3])).rows).toHaveLength(0);
      expect((await c.query<{ escala_id: string }>("select escala_id from alocacao where data = '2027-01-07'")).rows).toEqual([{ escala_id: ids.peGb }]);
      expect((await c.query<{ escala_id: string }>('select escala_id from escala_estado')).rows).toEqual([{ escala_id: ids.peGb }]);
      expect(exec.deixaDeEstar).toEqual([
        expect.objectContaining({ tipo: 'serviço', item: 'Praia' }),
        expect.objectContaining({ tipo: 'guarnição', item: 'Incêndio' }),
      ]);
      // a configuração da PE do 2º GB é a que vale: Bioma e a guarnição dela
      expect((await c.query<{ servico_id: string }>('select servico_id from escala_servico where escala_id = $1', [ids.peGb])).rows).toEqual([{ servico_id: ids.bioma }]);
    });
  });

  it('funcaoPadraoComAcumulo: a fusão de uma escala com funções padrão em acúmulo passa, e o acúmulo vai junto', async () => {
    await executar(async ({ c, exec }) => {
      expect(exec.recusas.some((r) => /^PE/.test(r.item))).toBe(false);
      expect((await c.query<{ escala_id: string; funcao_id: string }>('select escala_id, funcao_id from funcao_padrao')).rows).toEqual([{ escala_id: ids.peGb, funcao_id: ids.chefe }]);
      expect((await c.query<{ escala_id: string }>('select escala_id from funcao_padrao_acumulo')).rows).toEqual([{ escala_id: ids.peGb }]);
      expect(exec.reapontados).toContainEqual({ cadastro: 'escala', tabela: 'funcao_padrao_acumulo', registros: 1 });
    });
  });

  it('cotaRepetidaRecusa: o JES da 2ª SB e o da raiz têm cota no mesmo mês; a fusão recusa e mostra os dois números, sem somar', async () => {
    await executar(async ({ c, exec }) => {
      const r = exec.recusas.find((x) => x.tabela === 'cota')!;
      expect(r.item).toMatch(/^JES/);
      expect(r.motivo).toMatch(/01\/2027.*3.*4/);
      // nada da fusão recusada ficou gravado: o JES da 2ª SB continua, com a cota dele
      expect((await c.query<{ quantidade: number }>('select quantidade from cota where servico_id = $1', [ids.jes2])).rows).toEqual([{ quantidade: 3 }]);
      expect((await c.query('select 1 from servico where id = $1', [ids.jes2])).rows).toHaveLength(1);
    });
  });

  it('turnoDiferenteRecusa: a cópia do Saldo da 5ª SB tem o turno B com outro horário: a fusão recusa e não mexe em nada', async () => {
    await executar(async ({ c, exec }) => {
      const r = exec.recusas.find((x) => x.tabela === 'turno')!;
      expect(r.item).toMatch(/^Saldo/);
      expect(r.motivo).toMatch(/turno B.*19:00.*07:00.*20:00.*08:00/);
      expect((await c.query('select 1 from servico where id = $1', [ids.saldo5])).rows).toHaveLength(1);
      expect((await c.query('select 1 from turno where servico_id = $1', [ids.saldo5])).rows).toHaveLength(2);
    });
  });

  it('a guarnição fundida perde as versões e a composição; a função repetida na composição fica uma vez; a que sobra mantém a composição dela', async () => {
    await executar(async ({ c, exec }) => {
      expect((await c.query('select 1 from guarnicao_versao where guarnicao_id = $1', [ids.resgate1])).rows).toHaveLength(0);
      expect(exec.apagados).toContainEqual(expect.objectContaining({ cadastro: 'guarnicao', tabela: 'guarnicao_versao', registros: 1 }));
      expect((await c.query<{ funcao_id: string }>('select funcao_id from composicao where guarnicao_versao_id = $1', [ids.vResgateGb])).rows).toEqual([{ funcao_id: ids.chefe }]);
      // a função SOCORRISTA da 2ª SB sumiu, e o que apontava para ela aponta para a da raiz
      expect((await c.query('select 1 from funcao where id = $1', [ids.socorrista2])).rows).toHaveLength(0);
    });
  });

  it('as posses: o que sobra passa a ser do CBMPE (o id não muda); os nomes trocados saem; o resultado final não tem cópia de fixo nem nome repetido, salvo o que o usuário manteve', async () => {
    await executar(async ({ c, exec }) => {
      expect((await c.query<{ unidade_id: string }>('select unidade_id from escala where id = $1', [ids.peGb])).rows).toEqual([{ unidade_id: raiz }]);
      expect((await c.query<{ unidade_id: string }>('select unidade_id from servico where id = $1', [ids.bioma])).rows).toEqual([{ unidade_id: raiz }]);
      expect((await c.query<{ unidade_id: string }>('select unidade_id from guarnicao where id = $1', [ids.resgateGb])).rows).toEqual([{ unidade_id: raiz }]);
      expect((await c.query<{ nome: string }>('select nome from escala where id = $1', [ids.ordinario1])).rows).toEqual([{ nome: 'Ordinário 1ªSB/2ºGB' }]);
      expect((await c.query<{ nome: string }>('select nome from guarnicao where id = $1', [ids.apoio1])).rows).toEqual([{ nome: 'Apoio SB1T/GBT' }]);
      // a adaptada mantida continua como estava, com a adaptação
      expect((await c.query<{ nome: string; adapta_id: string }>('select nome, adapta_id from guarnicao where id = $1', [ids.apoio2])).rows).toEqual([{ nome: 'Apoio', adapta_id: ids.apoio }]);
      expect(exec.recusas.map((r) => r.tabela).sort()).toEqual(['cota', 'turno']);
    });
  });

  it('a escala do mês já lançada da 1ª SB continua na escala dela, pelo id, e a lista de guarnições do "Ordinário 1ªSB/2ºGB" não muda', async () => {
    await executar(async ({ c, exec }) => {
      expect((await c.query<{ escala_id: string }>("select distinct escala_id from alocacao where data < '2027-01-07'")).rows).toEqual([{ escala_id: ids.plantao }]);
      const g = (await c.query<{ guarnicao_id: string }>('select eg.guarnicao_id from escala_guarnicao eg join escala_vinculo_versao v on v.id = eg.versao_id where v.escala_id = $1', [ids.ordinario1])).rows;
      expect(g).toEqual([{ guarnicao_id: ids.apoio1 }]);
      // o serviço do Ordinário da 1ª SB era a cópia do Saldo: passa a ser o do CBMPE
      expect((await c.query<{ servico_id: string }>('select servico_id from escala_servico where escala_id = $1', [ids.ordinario1])).rows).toEqual([{ servico_id: ids.saldo }]);
    });
  });
});

describe('executarFusoes: os casos que recusam e os que seguem a adaptação', () => {
  it('a escala fundida com alocação de um serviço que a escala que sobra não tem: a fusão recusa (a alocação não ficaria numa escala que tem o serviço) e a PE da 3ª SB continua', async () => {
    const r = await simular(async (c) => {
      const turnoDaPraia = (await c.query<{ id: string }>('select id from turno where servico_id = $1', [ids.praia])).rows[0]!.id;
      await inserir(c, 'alocacao', { militar_id: militar, escala_id: ids.pe3, unidade_id: sb3, servico_id: ids.praia, turno_id: turnoDaPraia, data: '2027-01-08', origem: 'manual' });
      const exec = await executarFusoes(c, await planejarFusoes(c, DECISOES));
      return { exec, vinculosDaPe3: (await c.query('select 1 from escala_servico where escala_id = $1', [ids.pe3])).rows.length, sobrou: (await c.query('select 1 from escala where id = $1', [ids.pe3])).rows.length, alocacoes: (await c.query<{ escala_id: string }>("select escala_id from alocacao where data = '2027-01-07'")).rows };
    });
    expect(r.exec.recusas.find((x) => x.tabela === 'alocacao')).toMatchObject({ item: expect.stringMatching(/^PE/), motivo: 'O serviço não faz parte desta escala' });
    expect(r.sobrou).toBe(1);
    // a recusa desfez a fusão inteira daquele item: a alocação do Bioma continua na PE da 3ª SB
    expect(r.alocacoes).toEqual([{ escala_id: ids.pe3 }]);
    expect(r.vinculosDaPe3).toBe(2);
  });

  it('cópia de fixo dentro de uma escala que também se funde: o serviço se junta primeiro, e a alocação passa para a escala que sobra sem recusa', async () => {
    await executar(async ({ c, exec }) => {
      expect(exec.recusas.filter((r) => /Ordinário/.test(r.item))).toEqual([]);
      expect((await c.query<{ escala_id: string; servico_id: string }>("select escala_id, servico_id from alocacao where data = '2027-01-12'")).rows).toEqual([{ escala_id: ids.ordinario, servico_id: ids.saldo }]);
      // o Saldo que a Ordinário da 1ª SB tinha é o do CBMPE, que a Ordinário de cima já tem: não "deixa de estar"
      expect(exec.deixaDeEstar.some((d) => d.item === 'Saldo')).toBe(false);
    }, SEM_DECISAO);
  });

  it('composição repetida com valores diferentes (mínimo 1 e 2): a fusão das funções recusa, e com os mesmos valores apaga a repetida', async () => {
    const r = await simular(async (c) => {
      const ronda = await inserir(c, 'guarnicao', { unidade_id: raiz, nome: 'Ronda' });
      const v = await inserir(c, 'guarnicao_versao', { guarnicao_id: ronda, vigencia_desde: '2026-11-01', ativa: true });
      await inserir(c, 'composicao', { guarnicao_versao_id: v, funcao_id: ids.socorrista, minimo: 1, ordem: 1 });
      await inserir(c, 'composicao', { guarnicao_versao_id: v, funcao_id: ids.socorrista2, minimo: 2, ordem: 2 });
      const exec = await executarFusoes(c, await planejarFusoes(c, DECISOES));
      return { exec, ainda: (await c.query('select 1 from funcao where id = $1', [ids.socorrista2])).rows.length, linhas: (await c.query('select 1 from composicao where guarnicao_versao_id = $1', [v])).rows.length };
    });
    expect(r.exec.recusas.find((x) => x.tabela === 'composicao')).toMatchObject({ item: expect.stringMatching(/^SOCORRISTA/), motivo: expect.stringMatching(/valores diferentes/) });
    // a função repetida continua, com as duas linhas da composição da Ronda
    expect(r.ainda).toBe(1);
    expect(r.linhas).toBe(2);
  });

  it('adaptacaoDoFundido: quem era adaptação do item fundido passa a ser adaptação do que sobra', async () => {
    const r = await simular(async (c) => {
      const extraGb = await inserir(c, 'servico', { unidade_id: gb, nome: 'Extra', tipo: 'diaria', cor: '#2F8F5B' });
      const extra2 = await inserir(c, 'servico', { unidade_id: sb2, nome: 'Extra', tipo: 'diaria', cor: '#2F8F5B' });
      const filho = await inserir(c, 'servico', { unidade_id: sb5, nome: 'Extra da 5', tipo: 'diaria', cor: '#2F8F5B', adapta_id: extra2, adaptacao_desde: '2027-01-01' });
      const exec = await executarFusoes(c, await planejarFusoes(c, SEM_DECISAO));
      return { exec, adapta: (await c.query<{ adapta_id: string }>('select adapta_id from servico where id = $1', [filho])).rows[0]!.adapta_id, extraGb };
    });
    expect(r.adapta).toBe(r.extraGb);
  });
});

describe('executarFusoes: a linha do papel (0128), só quando a tabela existe (o passo se pula sem ela)', () => {
  it('sem a tabela (banco de antes da 0128), a execução passa sem o passo do papel', async () => {
    const exec = await simular(async (c) => {
      await c.exec('drop table servico_do_papel');
      const e = await executarFusoes(c, await planejarFusoes(c, DECISOES));
      return e;
    });
    expect(exec.papeisIguaisAoDeCima).toBe(0);
  });

  it('papelIgualAoDeCimaSai: a linha da 1ª SB que passa a apontar para o mesmo serviço da unidade de cima é apagada; a que difere fica', async () => {
    const exec = await simular(async (c) => {
      // a tabela é a da 0128 (a carga e o gatilho já puseram linhas): o teste parte só das suas
      await c.exec('delete from servico_do_papel');
      await c.query("insert into servico_do_papel (unidade_id, papel, servico_id) values ($1, 'rodizio', $2), ($3, 'rodizio', $4), ($5, 'administrativo', $6)", [raiz, ids.saldo, sb1, ids.saldo1, sb2, ids.bioma]);
      const plano = await planejarFusoes(c, DECISOES);
      const e = await executarFusoes(c, plano);
      const linhas = (await c.query<{ unidade_id: string; papel: string; servico_id: string }>('select unidade_id, papel, servico_id from servico_do_papel order by papel, unidade_id')).rows;
      return { e, linhas };
    });
    expect(exec.e.papeisIguaisAoDeCima).toBe(1);
    expect(exec.linhas.map((l) => [l.papel, l.unidade_id, l.servico_id])).toEqual([
      ['administrativo', sb2, ids.bioma],
      ['rodizio', raiz, ids.saldo],
    ]);
  });
});

const contagens = async () => ({
  servico: await conta('servico'), escala: await conta('escala'), guarnicao: await conta('guarnicao'), funcao: await conta('funcao'), turno: await conta('turno'),
  alocacao: await conta('alocacao'), alocacoesDaPe3: await conta('alocacao', 'escala_id = $1', [ids.pe3]), donasNaRaiz: await conta('escala', 'unidade_id = $1', [raiz]), nomeApoio1: (await banco.query<{ nome: string }>('select nome from guarnicao where id = $1', [ids.apoio1])).rows[0]!.nome,
});

describe('fundirNoBanco: a prévia e a gravação', () => {
  it('semAplicarNadaMuda: sem --aplicar tudo roda e é desfeito; o relatório diz que foi só a prévia, e as contagens são as mesmas antes e depois', async () => {
    const antes = await contagens();
    const auditoriaAntes = await conta('auditoria');
    const r = await fundirNoBanco(banco, { decisoes: DECISOES, aplicar: false, esquema: 'public' });
    expect(r.gravou).toBe(false);
    expect(await contagens()).toEqual(antes);
    expect(await conta('auditoria')).toBe(auditoriaAntes);
    expect(r.relatorio).toMatch(/^# Fusões da herança e nomes únicos\n\n\*\*Prévia: nada foi gravado\.\*\*/);
    // a prévia mostra o que aconteceria, inclusive as recusas e o caso da subida em separado
    expect(r.relatorio).toContain('## Recusas');
    expect(r.relatorio).toContain('## Juntam por causa da subida');
    expect(r.relatorio).toContain('## Tomadas de posse');
    expect(r.relatorio).toContain('passa a se chamar "Ordinário 1ªSB/2ºGB"');
    expect(r.relatorio).toContain('deixa de ter: o serviço Praia, a guarnição Incêndio');
    expect(r.execucao.recusas.length).toBeGreaterThan(0);
  });

  it('recusaDesfaz: com --aplicar e uma recusa (a cota repetida, o turno de outro horário), nada é gravado, e o relatório diz por quê', async () => {
    const antes = await contagens();
    const r = await fundirNoBanco(banco, { decisoes: DECISOES, aplicar: true, esquema: 'public' });
    expect(r.gravou).toBe(false);
    expect(r.motivos).toEqual([expect.stringMatching(/^há 2 recusas$/), expect.stringMatching(/cópia de serviço fixo/), expect.stringMatching(/nomes? repetidos?/)].slice(0, 1).concat(r.motivos.slice(1)));
    expect(r.motivos[0]).toBe('há 2 recusas');
    expect(await contagens()).toEqual(antes);
    expect(r.relatorio).toMatch(/\*\*Nada foi gravado\*\*, mesmo com `--aplicar`: há 2 recusas/);
  });

  it('uma decisão "mantém" que não se acha no banco também desfaz tudo', async () => {
    const r = await fundirNoBanco(banco, { decisoes: { mantem: [{ cadastro: 'servico', unidade: '1ª SB', nome: 'Não existe' }] }, aplicar: true, esquema: 'public' });
    expect(r.gravou).toBe(false);
    expect(r.motivos.join(' ')).toMatch(/1 decisão "mantém" não foi achada/);
    expect(r.relatorio).toMatch(/A decisão de manter o serviço "Não existe" na 1ª SB não foi achada/);
  });

  it('só roda no real ou no espelho, e o esquema que não existe é recusado', async () => {
    await expect(fundirNoBanco(banco, { decisoes: SEM_DECISAO, aplicar: false, esquema: 'outro' })).rejects.toThrow(/só rodam no banco real/);
    await expect(fundirNoBanco(banco, { decisoes: SEM_DECISAO, aplicar: false, esquema: 'laboratorio' })).rejects.toThrow(/não existe/);
  });
});

describe('argumentosDasFusoes', () => {
  it('as decisões são obrigatórias; o padrão é a prévia no real, com saída fusoes-heranca.md; --aplicar liga a gravação', () => {
    expect(() => argumentosDasFusoes([])).toThrow(/--decisoes/);
    expect(argumentosDasFusoes(['--decisoes', 'd.json'])).toEqual({ decisoes: 'd.json', saida: 'fusoes-heranca.md', esquema: 'public', aplicar: false });
    expect(argumentosDasFusoes(['--decisoes', 'd.json', '--saida', 's.md', '--esquema', 'laboratorio', '--aplicar'])).toEqual({ decisoes: 'd.json', saida: 's.md', esquema: 'laboratorio', aplicar: true });
    expect(() => argumentosDasFusoes(['--decisoes', 'd.json', '--tudo'])).toThrow(/Argumento desconhecido: --tudo/);
    expect(() => argumentosDasFusoes(['--decisoes'])).toThrow(/Falta o valor de --decisoes/);
  });
});

describe('fundirNoBanco: um banco limpo, sem recusa', () => {
  beforeAll(async () => {
    await montar();
    // tira o que recusa (a cota do mesmo mês e o turno de outro horário) para a gravação poder passar
    await banco.query('delete from cota where servico_id = $1', [ids.jes]);
    await banco.query("update turno set inicio = '20:00', fim = '08:00' where servico_id = $1 and letra = 'B'", [ids.saldo5]);
    // e põe um item que faria o nome novo ainda se repetir depois do que a decisão manda
    await guarnicao(raiz, 'Apoio 1ªSB/2ºGB');
  }, 180000);

  it('sobrouRepetidoDesfaz: uma decisão que deixa um nome repetido (o nome novo e o do fallback já existem) não grava', async () => {
    const antes = await contagens();
    const r = await fundirNoBanco(banco, { decisoes: { mantem: [{ cadastro: 'guarnicao', unidade: '1ª SB', nome: 'Apoio', novoNome: 'Apoio' }, ...DECISOES.mantem.slice(1)] }, aplicar: true, esquema: 'public' });
    expect(r.execucao.recusas).toEqual([]);
    expect(r.gravou).toBe(false);
    expect(r.motivos).toEqual([expect.stringMatching(/ainda há 1 nome repetido na mesma linha/)]);
    expect(await contagens()).toEqual(antes);
    expect(r.relatorio).toMatch(/- A guarnição "Apoio 1ªSB\/2ºGB" na 1ª SB repete o nome de outra na linha/);
  });

  it('aplicarGrava: sem recusa e sem sobra, com --aplicar grava; o relatório diz que foi gravado, e o que sobra repetido é só o que o usuário mandou manter', async () => {
    const antes = await contagens();
    const pasta = mkdtempSync(join(tmpdir(), 'fusoes-'));
    try {
      writeFileSync(join(pasta, 'decisoes.json'), JSON.stringify(DECISOES));
      const r = await gravarFusoes(banco, { decisoes: join(pasta, 'decisoes.json'), saida: join(pasta, 'saida.md'), esquema: 'public', aplicar: true });
      expect(r.execucao.recusas).toEqual([]);
      expect(r.gravou).toBe(true);
      const depois = await contagens();
      expect(depois.servico).toBeLessThan(antes.servico);
      expect(depois.escala).toBe(antes.escala - 1);
      expect(depois.nomeApoio1).toBe('Apoio SB1T/GBT');
      expect(depois.donasNaRaiz).toBeGreaterThan(antes.donasNaRaiz);
      expect(readFileSync(join(pasta, 'saida.md'), 'utf8')).toMatch(/^# Fusões da herança e nomes únicos\n\n\*\*Gravado\.\*\*/);
      // o que sobrou: nenhuma cópia de fixo e só o Apoio mantido sem nome novo
      expect(r.depois.copiasDosFixos).toEqual([]);
      expect(r.depois.nomesRepetidos.filter((n) => n.cadastro !== 'equipe').map((n) => [n.cadastro, n.unidade, n.nome])).toEqual([['guarnicao', '2ª SB', 'Apoio']]);
      // rodar de novo não acha nada a fazer
      const outra = await fundirNoBanco(banco, { decisoes: { mantem: [{ cadastro: 'guarnicao', unidade: '2ª SB', nome: 'Apoio' }] }, aplicar: false, esquema: 'public' });
      expect(outra.plano).toEqual({ fusoes: [], posses: [], renomeios: [], naoAchados: [] });
    } finally {
      rmSync(pasta, { recursive: true, force: true });
    }
  });
});

describe('fundirNoBanco: o espelho do Laboratório', () => {
  it('esquemaDoEspelho: com --esquema laboratorio a prévia e a gravação mexem só no espelho; o real não muda', async () => {
    const b = await bancoComEspelho();
    bancos.push(b);
    // no espelho, o Saldo do CBMPE e uma cópia dele na 1ª SB (a árvore do espelho é a mesma do real)
    const raizEsp = (await b.query<{ id: string }>('select id from laboratorio.unidade where mae_id is null')).rows[0]!.id;
    const sb1Esp = (await b.query<{ id: string }>("select id from laboratorio.unidade where sigla = '1ª SB'")).rows[0]!.id;
    const nSaldos = async (esquema: string) => (await b.query<{ n: number }>(`select count(*)::int as n from ${esquema}.servico where lower(btrim(nome)) = 'saldo'`)).rows[0]!.n;
    await b.transacao(async (tx) => {
      await tx.exec('set local search_path to laboratorio, public');
      for (const u of [raizEsp, sb1Esp]) {
        if ((await tx.query("select 1 from servico where unidade_id = $1 and lower(btrim(nome)) = 'saldo'", [u])).rows.length) continue;
        const s = await inserir(tx, 'servico', { unidade_id: u, nome: 'Saldo', tipo: 'ordinario', cor: '#2F8F5B' });
        await inserir(tx, 'turno', { servico_id: s, letra: 'A', inicio: '08:00', fim: '20:00' });
      }
    });
    // a carga do espelho tem cópias de fixos sem original no CBMPE e com outros horários: o CBMPE ganha os que faltam, e as cópias ficam com os horários dele (a fusão recusa horário diferente, e aqui o assunto é o esquema)
    await b.transacao(async (tx) => {
      await tx.exec('set local search_path to laboratorio, public');
      await tx.query(
        `insert into servico (unidade_id, nome, tipo, cor) select distinct on (lower(btrim(s.nome))) $1, btrim(s.nome), s.tipo, s.cor from servico s
          where s.fixo and s.unidade_id <> $1 and not exists (select 1 from servico r where r.unidade_id = $1 and lower(btrim(r.nome)) = lower(btrim(s.nome)))`,
        [raizEsp],
      );
      await tx.query(
        `insert into turno (servico_id, letra, inicio, fim) select distinct on (rs.id, t.letra) rs.id, t.letra, t.inicio, t.fim from turno t
           join servico s on s.id = t.servico_id and s.fixo and s.unidade_id <> $1 join servico rs on rs.unidade_id = $1 and lower(btrim(rs.nome)) = lower(btrim(s.nome))
          where not exists (select 1 from turno x where x.servico_id = rs.id and x.letra = t.letra)`,
        [raizEsp],
      );
      await tx.query(
        `update turno c set inicio = r.inicio, fim = r.fim from servico s, servico rs, turno r
          where c.servico_id = s.id and s.fixo and s.unidade_id <> $1 and rs.unidade_id = $1 and lower(btrim(rs.nome)) = lower(btrim(s.nome)) and r.servico_id = rs.id and r.letra = c.letra`,
        [raizEsp],
      );
    });
    const [antesEsp, antesReal] = [await nSaldos('laboratorio'), await nSaldos('public')];
    expect(antesEsp).toBeGreaterThanOrEqual(2);
    const previa = await fundirNoBanco(b, { decisoes: SEM_DECISAO, aplicar: false, esquema: 'laboratorio' });
    expect(previa.relatorio).toContain('o espelho do Laboratório');
    expect(previa.plano.fusoes.some((f) => f.cadastro === 'servico' && f.motivo === 'copia_do_fixo')).toBe(true);
    expect(await nSaldos('laboratorio')).toBe(antesEsp);
    const gravada = await fundirNoBanco(b, { decisoes: SEM_DECISAO, aplicar: true, esquema: 'laboratorio' });
    expect(gravada.execucao.recusas).toEqual([]);
    expect(gravada.motivos).toEqual([]);
    expect(gravada.depois.esquema).toBe('laboratorio');
    expect(await nSaldos('laboratorio')).toBeLessThan(antesEsp);
    expect(await nSaldos('public')).toBe(antesReal);
  }, 180000);
});

// 6.303: a fusão da guarnição leva o lançamento do ESE (e as funções do ESE) para a que sobra, e o relatório diz o que passou. Dados fictícios; o lançamento e as funções são do catálogo da carga (0117).
describe('a guarnição fundida leva o lançamento do ESE (6.303)', () => {
  let lancIncendio: { id: string; nome: string }, lancAph: { id: string; nome: string };
  let funcIncendio: string[], funcAph: string[];
  const MSG_DIFERENTES = 'as duas guarnições estão marcadas com lançamentos diferentes do ESE; marque o mesmo lançamento nas duas, ou mantenha a de baixo como própria';
  const lanc = async (c: Consulta, guarnicaoId: string | undefined) => (await c.query<{ l: string | null }>('select ese_lancamento_id as l from guarnicao where id = $1', [guarnicaoId])).rows[0]!.l;
  const marcar = async (c: Consulta, guarnicaoId: string | undefined, lancamento: string) => {
    await c.query('update guarnicao set ese_lancamento_id = $1 where id = $2', [lancamento, guarnicaoId]);
  };
  const funcoesDoEse = async (c: Consulta, guarnicaoId: string | undefined) => (await c.query<{ funcao_id: string }>('select funcao_id from guarnicao_funcao_ese where guarnicao_id = $1 order by funcao_id', [guarnicaoId])).rows.map((r) => r.funcao_id);
  /** roda o plano e a execução numa transação que será desfeita, depois de `prepara` */
  const comPreparo = <T>(prepara: (c: Consulta) => Promise<void>, ver: (r: { exec: Awaited<ReturnType<typeof executarFusoes>>; c: Consulta }) => Promise<T>) =>
    simular(async (c) => {
      await prepara(c);
      const exec = await executarFusoes(c, await planejarFusoes(c, DECISOES));
      return ver({ exec, c });
    });

  beforeAll(async () => {
    await montar(); // um banco novo: os de antes podem ter gravado fusões de verdade
    const item = async (nome: string) => (await banco.query<{ id: string; nome: string }>("select id, nome from ese_item where tipo = 'lancamento' and nome = $1", [nome])).rows[0]!;
    lancIncendio = await item('UNIDADE TÁTICA DE INCÊNDIO');
    lancAph = await item('UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR');
    const filhos = async (pai: string) => (await banco.query<{ id: string }>("select id from ese_item where tipo = 'funcao' and pai_id = $1 order by ordem limit 2", [pai])).rows.map((r) => r.id);
    funcIncendio = await filhos(lancIncendio.id);
    funcAph = await filhos(lancAph.id);
    // a Resgate da 1ª SB está marcada para o ESE (lançamento e duas funções), como no banco real; a do 2º GB, a que sobra, não
    await banco.query('update guarnicao set ese_lancamento_id = $1 where id = $2', [lancAph.id, ids.resgate1]);
    await banco.query('insert into guarnicao_funcao_ese (guarnicao_id, funcao_id, ese_funcao_id) values ($1, $2, $3), ($1, $4, $5)', [ids.resgate1, ids.socorrista, funcAph[0], ids.socorrista2, funcAph[1]]);
  }, 180000);
  afterAll(async () => {
    await banco.query('delete from guarnicao_funcao_ese where guarnicao_id = $1', [ids.resgate1]);
    await banco.query('update guarnicao set ese_lancamento_id = null where id = $1', [ids.resgate1]);
  });

  it('passaOLancamento: a de baixo, marcada, se junta à de cima, sem marca: não há recusa, a de cima fica com o lançamento e com as funções do ESE', async () => {
    await executar(async ({ c, exec }) => {
      expect(exec.recusas.filter((r) => /^Resgate/.test(r.item))).toEqual([]);
      expect(await lanc(c, ids.resgateGb)).toBe(lancAph.id);
      expect((await c.query('select 1 from guarnicao where id = $1', [ids.resgate1])).rows).toHaveLength(0);
      expect(await funcoesDoEse(c, ids.resgateGb)).toEqual([ids.socorrista, ids.socorrista2].sort());
      expect(exec.lancamentosDoEse).toEqual([{ item: 'Resgate', de: expect.stringContaining('1ª SB'), para: expect.stringContaining('2º GB'), paraNome: 'Resgate', lancamento: lancAph.nome }]);
    });
  });

  it('mesmoLancamento: as duas com o mesmo lançamento se juntam como antes, sem aviso de lançamento', async () => {
    await comPreparo(
      (c) => marcar(c, ids.resgateGb, lancAph.id),
      async ({ c, exec }) => {
        expect(exec.recusas.filter((r) => /^Resgate/.test(r.item))).toEqual([]);
        expect(await lanc(c, ids.resgateGb)).toBe(lancAph.id);
        expect(exec.lancamentosDoEse).toEqual([]);
      },
    );
  });

  it('lancamentosDiferentes: recusa com o motivo, e a fusão desse item não é feita', async () => {
    await comPreparo(
      (c) => marcar(c, ids.resgateGb, lancIncendio.id),
      async ({ c, exec }) => {
        expect(exec.recusas.filter((r) => /^Resgate/.test(r.item))).toEqual([expect.objectContaining({ tabela: 'guarnicao', motivo: MSG_DIFERENTES })]);
        expect((await c.query('select 1 from guarnicao where id = $1', [ids.resgate1])).rows).toHaveLength(1);
        expect(await lanc(c, ids.resgateGb)).toBe(lancIncendio.id);
        expect(await lanc(c, ids.resgate1)).toBe(lancAph.id);
        expect(exec.lancamentosDoEse).toEqual([]);
      },
    );
  });

  it('fundidaSemLancamento: a de baixo sem marca se junta à de cima marcada, e nada muda', async () => {
    await comPreparo(
      async (c) => {
        await c.query('delete from guarnicao_funcao_ese where guarnicao_id = $1', [ids.resgate1]);
        await c.query('update guarnicao set ese_lancamento_id = null where id = $1', [ids.resgate1]);
        await marcar(c, ids.resgateGb, lancIncendio.id);
      },
      async ({ c, exec }) => {
        expect(exec.recusas.filter((r) => /^Resgate/.test(r.item))).toEqual([]);
        expect(await lanc(c, ids.resgateGb)).toBe(lancIncendio.id);
        expect(exec.lancamentosDoEse).toEqual([]);
      },
    );
  });

  it('duasDeBaixo: uma com lançamento e a outra sem se juntam à mesma de cima, e a de cima fica com o lançamento (qualquer que seja a ordem)', async () => {
    for (const quemTem of [ids.incendio2, ids.incendioSpe]) {
      await comPreparo(
        (c) => marcar(c, quemTem, lancIncendio.id),
        async ({ c, exec }) => {
          expect(exec.recusas.filter((r) => /^Incêndio/.test(r.item))).toEqual([]);
          expect(await lanc(c, ids.incendioGb)).toBe(lancIncendio.id);
          expect(exec.lancamentosDoEse.filter((x) => x.item === 'Incêndio')).toHaveLength(1);
          expect((await c.query('select 1 from guarnicao where id = any($1)', [[ids.incendio2, ids.incendioSpe]])).rows).toHaveLength(0);
        },
      );
    }
  });

  it('duasDeBaixoDiferentes: a primeira passa o lançamento e a seguinte, com outro, cai na recusa', async () => {
    await comPreparo(
      async (c) => {
        await marcar(c, ids.incendio2, lancIncendio.id);
        await marcar(c, ids.incendioSpe, lancAph.id);
      },
      async ({ c, exec }) => {
        const r = exec.recusas.filter((x) => /^Incêndio/.test(x.item));
        expect(r).toEqual([expect.objectContaining({ motivo: MSG_DIFERENTES })]);
        expect(await lanc(c, ids.incendioGb)).toBe(lancIncendio.id);
        expect(r[0]!.item).toMatch(/SPE|Incêndio/);
        expect(exec.lancamentosDoEse.filter((x) => x.item === 'Incêndio')).toHaveLength(1);
      },
    );
  });

  it('funcoesDeOutroLancamento: a fundida com funções do ESE de um lançamento antigo (a tela troca o lançamento sem apagar as linhas) não é recusada pelo gatilho; as linhas que já não valem saem', async () => {
    await comPreparo(
      async (c) => {
        // a Resgate da 1ª SB passou do lançamento do APH para o de Incêndio, e as duas linhas antigas (do APH) ficaram; a de cima não tem lançamento
        await c.query('update guarnicao set ese_lancamento_id = $1 where id = $2', [lancIncendio.id, ids.resgate1]);
      },
      async ({ c, exec }) => {
        expect(exec.recusas.filter((r) => /^Resgate/.test(r.item))).toEqual([]);
        expect(await lanc(c, ids.resgateGb)).toBe(lancIncendio.id);
        expect(await funcoesDoEse(c, ids.resgateGb)).toEqual([]);
        expect(exec.apagados).toContainEqual({ cadastro: 'guarnicao', tabela: 'guarnicao_funcao_ese', registros: 2 });
      },
    );
  });

  it('previaDesfaz: na prévia o lançamento passado é desfeito junto, e o relatório tem a seção nova com a linha de cada guarnição', async () => {
    const r = await fundirNoBanco(banco, { decisoes: DECISOES, aplicar: false, esquema: 'public' });
    expect(r.gravou).toBe(false);
    expect(await lanc(banco, ids.resgateGb)).toBeNull();
    expect((await banco.query('select 1 from guarnicao where id = $1', [ids.resgate1])).rows).toHaveLength(1);
    expect(r.relatorio).toContain('## O lançamento do ESE que passa para a guarnição que sobra');
    expect(r.relatorio).toMatch(new RegExp(`- "Resgate" na .*1ª SB leva o lançamento "${lancAph.nome}" para "Resgate" no .*2º GB`));
    // a seção vem logo depois das tomadas de posse
    expect(r.relatorio.indexOf('## Tomadas de posse')).toBeLessThan(r.relatorio.indexOf('## O lançamento do ESE que passa'));
  });

  it('semLancamentoAPassar: sem nenhum lançamento a passar, a seção não aparece', async () => {
    const antes = await banco.query<{ l: string }>('select ese_lancamento_id as l from guarnicao where id = $1', [ids.resgate1]);
    await banco.query('update guarnicao set ese_lancamento_id = null where id = $1', [ids.resgate1]);
    await banco.query('delete from guarnicao_funcao_ese where guarnicao_id = $1', [ids.resgate1]);
    try {
      const r = await fundirNoBanco(banco, { decisoes: DECISOES, aplicar: false, esquema: 'public' });
      expect(r.relatorio).not.toContain('O lançamento do ESE que passa');
    } finally {
      await banco.query('update guarnicao set ese_lancamento_id = $1 where id = $2', [antes.rows[0]!.l, ids.resgate1]);
      await banco.query('insert into guarnicao_funcao_ese (guarnicao_id, funcao_id, ese_funcao_id) values ($1, $2, $3), ($1, $4, $5)', [ids.resgate1, ids.socorrista, funcAph[0], ids.socorrista2, funcAph[1]]);
    }
  });
});

// 6.303, ponto 3 da revisão: a escala e a guarnição de mesmo nome sobem juntas; a linha "deixa de ter a guarnição" não pode enganar
describe('o que deixa de estar na escala, com a guarnição que também se junta (6.303)', () => {
  /** uma escala "Seguro" e uma guarnição "Seguro" na unidade, com o vínculo entre elas */
  const seguro = async (c: Consulta, unidade: string, comVinculo = true) => {
    const e = await inserir(c, 'escala', { unidade_id: unidade, nome: 'Seguro', titulo: 'SEGURO', militares_doc: 'todos', dias_doc: 'todos' });
    const g = await inserir(c, 'guarnicao', { unidade_id: unidade, nome: 'Seguro' });
    if (comVinculo) {
      const v = await inserir(c, 'escala_vinculo_versao', { escala_id: e, vigencia_desde: '2026-11-01' });
      await inserir(c, 'escala_guarnicao', { versao_id: v, guarnicao_id: g, inicio: '08:00', fim: '20:00' });
    }
    return { e, g };
  };

  it('aEscalaQueSobraTemAGuarnicaoQueSobra: a linha não aparece (o item que a escala perdia é o mesmo que ela já tem)', async () => {
    await simular(async (c) => {
      const cima = await seguro(c, raiz);
      const baixo = await seguro(c, sb5);
      const exec = await executarFusoes(c, await planejarFusoes(c, DECISOES));
      expect((await c.query('select 1 from escala where id = $1', [baixo.e])).rows).toHaveLength(0);
      expect((await c.query('select 1 from guarnicao where id = $1', [baixo.g])).rows).toHaveLength(0);
      // a escala que sobra tem a guarnição que sobra
      expect((await c.query('select 1 from escala_guarnicao eg join escala_vinculo_versao v on v.id = eg.versao_id where v.escala_id = $1 and eg.guarnicao_id = $2', [cima.e, cima.g])).rows).toHaveLength(1);
      expect(exec.deixaDeEstar.filter((d) => d.item === 'Seguro')).toEqual([]);
    });
  });

  it('aEscalaQueSobraNaoTem: se a escala que sobra não tem a guarnição, a linha continua (é verdade) e a guarnição fundida some só da escala fundida', async () => {
    await simular(async (c) => {
      const cima = await seguro(c, raiz, false);
      await seguro(c, sb5);
      const exec = await executarFusoes(c, await planejarFusoes(c, DECISOES));
      expect(exec.deixaDeEstar.filter((d) => d.item === 'Seguro')).toEqual([expect.objectContaining({ tipo: 'guarnição', escala: expect.stringContaining('Seguro') })]);
      expect((await c.query('select 1 from escala_guarnicao eg join escala_vinculo_versao v on v.id = eg.versao_id where v.escala_id = $1', [cima.e])).rows).toHaveLength(0);
    });
  });
});

// 6.304: juntar itens de nomes diferentes ("junta" nas decisões) e conferir as vagas antes de gravar
const JUNTA: NonNullable<Decisoes['junta']>[number] = { cadastro: 'funcao', nome: 'Auxiliar', em: 'Auxiliar de Guarnição' };
const comJunta = (...junta: NonNullable<Decisoes['junta']>): Decisoes => ({ ...DECISOES, junta });

describe('lerDecisoes: a lista "junta" (6.304)', () => {
  it('aceita junta com e sem unidade, aparando os espaços; sem junta devolve como antes', () => {
    const base = { mantem: [] };
    expect(lerDecisoes({ ...base, junta: [{ cadastro: 'funcao', nome: ' Chefe ', em: ' Chefe de Guarnição ' }, { cadastro: 'funcao', nome: 'A', em: 'B', unidade: ' 1ª SB ' }] })).toEqual({
      mantem: [],
      junta: [{ cadastro: 'funcao', nome: 'Chefe', em: 'Chefe de Guarnição' }, { cadastro: 'funcao', nome: 'A', em: 'B', unidade: '1ª SB' }],
    });
    expect(lerDecisoes(base)).toEqual({ mantem: [] });
    expect('junta' in lerDecisoes(base)).toBe(false);
  });

  it('recusa junta sem nome, sem "em", com cadastro inválido, com unidade vazia ou que não é lista', () => {
    expect(() => lerDecisoes({ mantem: [], junta: 'x' })).toThrow(/"junta"/);
    expect(() => lerDecisoes({ mantem: [], junta: [{ cadastro: 'funcao', em: 'B' }] })).toThrow(/"junta".*"nome"/);
    expect(() => lerDecisoes({ mantem: [], junta: [{ cadastro: 'funcao', nome: 'A' }] })).toThrow(/"junta".*"em"/);
    expect(() => lerDecisoes({ mantem: [], junta: [{ cadastro: 'equipe', nome: 'A', em: 'B' }] })).toThrow(/"junta".*cadastro/);
    expect(() => lerDecisoes({ mantem: [], junta: [{ cadastro: 'funcao', nome: 'A', em: 'B', unidade: ' ' }] })).toThrow(/"junta".*"unidade"/);
    expect(() => lerDecisoes({ mantem: [], junta: [null] })).toThrow(/"junta"/);
  });
});

describe('a fusão junta funções de nomes diferentes (6.304)', () => {
  /** "Auxiliar" e "Auxiliar de Guarnição" em unidades que não se enxergam na mesma linha de nada: o que sobra é o de cima ou o mais antigo */
  const funcaoEm = (c: Consulta, unidade: string, nome: string) => inserir(c, 'funcao', { unidade_id: unidade, nome });
  const nomeDe = async (c: Consulta, funcaoId: string) => (await c.query<{ nome: string }>('select nome from funcao where id = $1', [funcaoId])).rows[0]?.nome;

  it('juntaChefe: "Auxiliar" na 1ª SB e "Auxiliar de Guarnição" no CBMPE se juntam, com o motivo "juncao"', async () => {
    await simular(async (c) => {
      await funcaoEm(c, sb1, 'Auxiliar');
      await funcaoEm(c, raiz, 'Auxiliar de Guarnição');
      const p = await planejarFusoes(c, comJunta(JUNTA));
      expect(nomes(p, 'funcao').filter((n) => n.includes('Auxiliar'))).toEqual([expect.stringMatching(/^Auxiliar@.*1ª SB.*→Auxiliar de Guarnição@CBMPE:juncao$/)]);
      expect(p.renomeios.filter((r) => r.cadastro === 'funcao')).toEqual([]);
      expect(p.naoAchados).toEqual([]);
    });
  });

  it('semJunta: sem a lista, os dois nomes seguem separados', async () => {
    await simular(async (c) => {
      await funcaoEm(c, sb1, 'Auxiliar');
      await funcaoEm(c, raiz, 'Auxiliar de Guarnição');
      const p = await planejarFusoes(c, DECISOES);
      expect(nomes(p, 'funcao').filter((n) => n.includes('Auxiliar'))).toEqual([]);
    });
  });

  it('juntaEmUnidadesForaDaMesmaLinha: a junção vale mesmo quando os dois nomes estão em ramos que não se cruzam', async () => {
    await simular(async (c) => {
      await funcaoEm(c, sb1, 'Auxiliar');
      await funcaoEm(c, sb2, 'Auxiliar de Guarnição');
      const p = await planejarFusoes(c, comJunta(JUNTA));
      expect(nomes(p, 'funcao').filter((n) => n.includes('Auxiliar'))).toHaveLength(1);
      expect(p.fusoes.find((f) => f.para.nome.startsWith('Auxiliar'))?.motivo).toBe('juncao');
    });
  });

  it('juntaRenomeiaOQueSobra: "Auxiliar" no CBMPE e "Auxiliar de Guarnição" na 1ª SB: sobra o do CBMPE, renomeado, e a execução grava o nome novo', async () => {
    await simular(async (c) => {
      const cima = await funcaoEm(c, raiz, 'Auxiliar');
      const baixo = await funcaoEm(c, sb1, 'Auxiliar de Guarnição');
      const p = await planejarFusoes(c, comJunta(JUNTA));
      expect(p.fusoes.filter((f) => f.cadastro === 'funcao' && f.de.id === baixo)).toEqual([expect.objectContaining({ motivo: 'juncao', para: expect.objectContaining({ id: cima }) })]);
      expect(p.renomeios.filter((r) => r.cadastro === 'funcao')).toEqual([expect.objectContaining({ id: cima, de: 'Auxiliar', para: 'Auxiliar de Guarnição' })]);
      const exec = await executarFusoes(c, p);
      expect(exec.recusas.filter((r) => /Auxiliar/.test(r.item))).toEqual([]);
      expect(await nomeDe(c, cima)).toBe('Auxiliar de Guarnição');
      expect(await nomeDe(c, baixo)).toBeUndefined();
    });
  });

  it('juntaComUnidade: com "unidade", só o item daquela unidade entra', async () => {
    await simular(async (c) => {
      const a1 = await funcaoEm(c, sb1, 'Auxiliar');
      await funcaoEm(c, sb2, 'Auxiliar');
      await funcaoEm(c, raiz, 'Auxiliar de Guarnição');
      const p = await planejarFusoes(c, comJunta({ ...JUNTA, unidade: '1ª SB' }));
      const dos = p.fusoes.filter((f) => f.cadastro === 'funcao' && f.motivo === 'juncao');
      expect(dos).toHaveLength(1);
      expect(dos[0]!.de.id).toBe(a1);
    });
  });

  it('juntaSemUnidade: sem "unidade", os itens "Auxiliar" de todas as unidades entram', async () => {
    await simular(async (c) => {
      await funcaoEm(c, sb1, 'Auxiliar');
      await funcaoEm(c, sb2, 'AUXILIAR');
      await funcaoEm(c, raiz, 'Auxiliar de Guarnição');
      const p = await planejarFusoes(c, comJunta(JUNTA));
      expect(p.fusoes.filter((f) => f.cadastro === 'funcao' && f.motivo === 'juncao')).toHaveLength(2);
    });
  });

  it('juntaNaoAchada: se nenhum item se chama "em", a junção vai para naoAchados e nada se junta', async () => {
    await simular(async (c) => {
      await funcaoEm(c, sb1, 'Auxiliar');
      const p = await planejarFusoes(c, comJunta(JUNTA));
      expect(p.naoAchados).toEqual([{ ...JUNTA, falta: 'em' }]);
      expect(p.fusoes.filter((f) => f.motivo === 'juncao')).toEqual([]);
    });
  });

  it('juntaSemItemParaJuntar: se nenhum item se chama "nome" (ou a unidade não tem), a junção também vai para naoAchados, com falta "nome"', async () => {
    await simular(async (c) => {
      await funcaoEm(c, raiz, 'Auxiliar de Guarnição');
      await funcaoEm(c, sb2, 'Auxiliar');
      const semNome = await planejarFusoes(c, comJunta({ ...JUNTA, nome: 'Auxilar' }));
      expect(semNome.naoAchados).toEqual([{ ...JUNTA, nome: 'Auxilar', falta: 'nome' }]);
      const unidadeErrada = await planejarFusoes(c, comJunta({ ...JUNTA, unidade: '1ª SB' }));
      expect(unidadeErrada.naoAchados).toEqual([{ ...JUNTA, unidade: '1ª SB', falta: 'nome' }]);
      const certa = await planejarFusoes(c, comJunta({ ...JUNTA, unidade: '2ª SB' }));
      expect(certa.naoAchados).toEqual([]);
    });
  });

  it('juntaEMantem: o item que também está no "mantem" fica de fora da junção', async () => {
    await simular(async (c) => {
      await funcaoEm(c, sb1, 'Auxiliar');
      const mantido = await funcaoEm(c, sb2, 'Auxiliar');
      await funcaoEm(c, raiz, 'Auxiliar de Guarnição');
      const d: Decisoes = { mantem: [{ cadastro: 'funcao', unidade: '2ª SB', nome: 'Auxiliar' }], junta: [JUNTA] };
      const p = await planejarFusoes(c, d);
      const dos = p.fusoes.filter((f) => f.cadastro === 'funcao' && f.motivo === 'juncao');
      expect(dos).toHaveLength(1);
      expect(dos.some((f) => f.de.id === mantido)).toBe(false);
    });
  });

  it('juntaDeOutroCadastro: a junção de "guarnicao" não toca as funções de mesmo nome', async () => {
    await simular(async (c) => {
      await funcaoEm(c, sb1, 'Auxiliar');
      await funcaoEm(c, raiz, 'Auxiliar de Guarnição');
      await inserir(c, 'guarnicao', { unidade_id: sb1, nome: 'Reserva' });
      await inserir(c, 'guarnicao', { unidade_id: raiz, nome: 'Reserva técnica' });
      const p = await planejarFusoes(c, comJunta({ cadastro: 'guarnicao', nome: 'Reserva', em: 'Reserva técnica' }));
      expect(nomes(p, 'funcao').filter((n) => n.includes('Auxiliar'))).toEqual([]);
      expect(nomes(p, 'guarnicao').filter((n) => n.includes('Reserva'))).toEqual([expect.stringMatching(/:juncao$/)]);
    });
  });

  it('alocacoesSeguemAFuncao: depois da execução, as alocações de "Auxiliar" apontam para "Auxiliar de Guarnição"', async () => {
    await simular(async (c) => {
      const velha = await funcaoEm(c, sb1, 'Auxiliar');
      const nova = await funcaoEm(c, raiz, 'Auxiliar de Guarnição');
      const g = await inserir(c, 'guarnicao', { unidade_id: raiz, nome: 'Base da junta' });
      await inserir(c, 'alocacao', { militar_id: militar, escala_id: ids.plantao, unidade_id: sb1, servico_id: ids.saldo, turno_id: ids.saldoA, data: '2027-01-20', guarnicao_id: g, funcao_id: velha, origem: 'manual' });
      const exec = await executarFusoes(c, await planejarFusoes(c, comJunta(JUNTA)));
      expect(exec.recusas.filter((r) => /Auxiliar/.test(r.item))).toEqual([]);
      expect((await c.query<{ funcao_id: string }>("select funcao_id from alocacao where data = '2027-01-20'")).rows).toEqual([{ funcao_id: nova }]);
    });
  });

  it('composicaoComAsDuasFuncoes: na mesma composição, com os mesmos valores a linha repetida sai; com valores diferentes, a fusão recusa', async () => {
    for (const [minimo, esperaRecusa] of [[1, false], [2, true]] as const) {
      await simular(async (c) => {
        const velha = await funcaoEm(c, sb1, 'Auxiliar');
        const nova = await funcaoEm(c, raiz, 'Auxiliar de Guarnição');
        const g = await inserir(c, 'guarnicao', { unidade_id: raiz, nome: `Composta ${minimo}` });
        const v = await inserir(c, 'guarnicao_versao', { guarnicao_id: g, vigencia_desde: '2026-11-01', ativa: true });
        await inserir(c, 'composicao', { guarnicao_versao_id: v, funcao_id: velha, minimo: 1, ordem: 1 });
        await inserir(c, 'composicao', { guarnicao_versao_id: v, funcao_id: nova, minimo, ordem: 2 });
        const exec = await executarFusoes(c, await planejarFusoes(c, comJunta(JUNTA)));
        const linhas = (await c.query('select 1 from composicao where guarnicao_versao_id = $1', [v])).rows.length;
        if (esperaRecusa) {
          expect(exec.recusas.find((r) => r.tabela === 'composicao')).toMatchObject({ motivo: expect.stringMatching(/valores diferentes/) });
          expect(linhas).toBe(2);
        } else {
          expect(exec.recusas.filter((r) => /Auxiliar/.test(r.item))).toEqual([]);
          expect(linhas).toBe(1);
        }
      });
    }
  });

  it('relatorio: a fusão tem o texto "você mandou juntar"', async () => {
    const r = await simular(async (c) => {
      await funcaoEm(c, sb1, 'Auxiliar');
      await funcaoEm(c, raiz, 'Auxiliar de Guarnição');
      return relatorioDasFusoes({ esquema: 'public', geradoEm: '2026-12-24', aplicar: false, gravou: false, motivos: [], plano: await planejarFusoes(c, comJunta(JUNTA)), execucao: { reapontados: [], apagados: [], recusas: [], deixaDeEstar: [], lancamentosDoEse: [], papeisIguaisAoDeCima: 0 }, depois: { copiasDosFixos: [], nomesRepetidos: [] } as never, repetidosQueSobram: [], mantidosComoEstao: [], equipesRepetidas: 0, foraDaComposicao: [], vagas: { passamParaDentro: 0, continuamFora: 0 } });
    });
    expect(r).toContain('(você mandou juntar)');
  });

  it('juntaNaoAchada no relatório e na prévia: com --aplicar, nada é gravado e o motivo diz que a junção não foi achada', async () => {
    const r = await fundirNoBanco(banco, { decisoes: comJunta({ cadastro: 'funcao', nome: 'Inexistente', em: 'Também inexistente' }), aplicar: true, esquema: 'public' });
    expect(r.gravou).toBe(false);
    expect(r.motivos.join(' ')).toMatch(/junç/);
    expect(r.relatorio).toContain('nenhum item se chama "Também inexistente"');
    expect(r.relatorio).toContain('1 junção que não se achou no banco');
  });
});

// 6.304, tarefa 2: a conferência das vagas. Um banco novo, sem a cota e sem o turno que recusam (como no "banco limpo"), para a gravação poder passar quando está tudo em ordem.
describe('a fusão confere as vagas antes de gravar (6.304)', () => {
  const SEM_FORA = 'sem alocação fora da composição';
  const rodar = (d: Decisoes, aplicar = true) => simular((c) => fundirNaTransacao(c, { decisoes: d, aplicar, esquema: 'public' }));
  const novaFuncao = (c: Consulta, unidade: string, nome: string) => inserir(c, 'funcao', { unidade_id: unidade, nome });
  const novaGuarnicao = (c: Consulta, unidade: string, nome: string) => inserir(c, 'guarnicao', { unidade_id: unidade, nome });
  /** a versão da guarnição desde o mês, com as funções dadas na composição (mínimo 1) */
  const comVersao = async (c: Consulta, g: string, desde: string, funcoes: string[], minimo = 1) => {
    const v = await inserir(c, 'guarnicao_versao', { guarnicao_id: g, vigencia_desde: desde, ativa: true });
    for (const [i, f] of funcoes.entries()) await inserir(c, 'composicao', { guarnicao_versao_id: v, funcao_id: f, minimo, ordem: i + 1 });
    return v;
  };
  const escalar = (c: Consulta, dia: string, g: string | null, f: string | null) =>
    inserir(c, 'alocacao', { militar_id: militar, escala_id: ids.plantao, unidade_id: sb1, servico_id: ids.saldo, turno_id: ids.saldoA, data: dia, guarnicao_id: g, funcao_id: f, origem: 'manual' });
  /** "Ronda B" na 1ª SB (baixo) e no CBMPE (cima), com a função "Líder" embaixo e "Líder de Guarnição" em cima, e duas alocações de "Líder" na guarnição de baixo */
  const rondaB = async (c: Consulta) => {
    const lider = await novaFuncao(c, sb1, 'Líder');
    const liderDeGuarnicao = await novaFuncao(c, raiz, 'Líder de Guarnição');
    const baixo = await novaGuarnicao(c, sb1, 'Ronda B');
    const cima = await novaGuarnicao(c, raiz, 'Ronda B');
    await comVersao(c, baixo, '2026-11-01', [lider]);
    await comVersao(c, cima, '2026-11-01', [liderDeGuarnicao]);
    await escalar(c, '2027-01-21', baixo, lider);
    await escalar(c, '2027-01-22', baixo, lider);
    return { lider, liderDeGuarnicao, baixo, cima };
  };
  const JUNTA_LIDER: NonNullable<Decisoes['junta']>[number] = { cadastro: 'funcao', nome: 'Líder', em: 'Líder de Guarnição' };
  const NOVO_MOTIVO = /ficam? fora da composição da guarnição que sobra/;

  beforeAll(async () => {
    await montar();
    await banco.query('delete from cota where servico_id = $1', [ids.jes]);
    await banco.query("update turno set inicio = '20:00', fim = '08:00' where servico_id = $1 and letra = 'B'", [ids.saldo5]);
  }, 180000);

  it('foraDepoisDaFusao: sem a junção, as alocações de "Líder" ficam fora da composição que sobra; com --aplicar nada é gravado, com o motivo novo', async () => {
    const r = await simular(async (c) => {
      await rondaB(c);
      const exec = await fundirNaTransacao(c, { decisoes: DECISOES, aplicar: true, esquema: 'public' });
      return exec;
    });
    expect(r.execucao.recusas).toEqual([]);
    expect(r.gravou).toBe(false);
    expect(r.foraDaComposicao).toEqual([expect.objectContaining({ guarnicao: 'Ronda B', funcao: 'Líder', alocacoes: 2, militares: 1, de: '2027-01-21', ate: '2027-01-22', semVersao: false })]);
    expect(r.motivos).toEqual([expect.stringMatching(/^1 militar escalado fica fora da composição da guarnição que sobra$/)]);
    expect(r.relatorio).toContain('## Militares escalados que ficam fora da composição');
    expect(r.relatorio).toMatch(/- "Ronda B" no CBMPE, função "Líder": 2 alocações de 21\/01\/2027 a 22\/01\/2027 \(a composição que sobra não tem essa função\)/);
    // a seção vem logo depois do resumo
    expect(r.relatorio.indexOf('## Resumo')).toBeLessThan(r.relatorio.indexOf('## Militares escalados que ficam fora'));
    expect(r.relatorio.indexOf('## Militares escalados que ficam fora')).toBeLessThan(r.relatorio.indexOf('## Fusões'));
  });

  it('comAJuncaoNaoSobraNada: com a junção "Líder" em "Líder de Guarnição", a lista fica vazia e o motivo não aparece', async () => {
    const r = await simular(async (c) => {
      const { liderDeGuarnicao } = await rondaB(c);
      const exec = await fundirNaTransacao(c, { decisoes: comJunta(JUNTA_LIDER), aplicar: true, esquema: 'public' });
      return { exec, liderDeGuarnicao, funcoes: (await c.query<{ funcao_id: string }>("select funcao_id from alocacao where data in ('2027-01-21', '2027-01-22')")).rows.map((x) => x.funcao_id) };
    });
    expect(r.exec.execucao.recusas).toEqual([]);
    expect(r.exec.foraDaComposicao).toEqual([]);
    expect(r.exec.motivos).toEqual([]);
    expect(r.exec.gravou).toBe(true);
    expect(r.funcoes).toEqual([r.liderDeGuarnicao, r.liderDeGuarnicao]);
    expect(r.exec.relatorio).not.toContain('## Militares escalados que ficam fora');
  });

  it('foraAntesNaoConta: a alocação que já estava fora antes da fusão não aparece e não bloqueia, mas a leitura a enxerga', async () => {
    const r = await simular(async (c) => {
      const f = await novaFuncao(c, raiz, 'Sem lugar');
      const g = await novaGuarnicao(c, raiz, 'Guarnição sem a função');
      await comVersao(c, g, '2026-11-01', [ids.socorrista!]);
      await escalar(c, '2027-01-23', g, f);
      const antes = await foraDaComposicao(c);
      return { antes, exec: await fundirNaTransacao(c, { decisoes: DECISOES, aplicar: true, esquema: 'public' }) };
    });
    expect(r.antes).toEqual([expect.objectContaining({ guarnicao: 'Guarnição sem a função', funcao: 'Sem lugar', data: '2027-01-23', semVersao: false, acumulo: false })]);
    expect(r.exec.foraDaComposicao).toEqual([]);
    expect(r.exec.motivos).toEqual([]);
  });

  it('semVersaoNaData: a alocação de outubro na guarnição de baixo, e a que sobra só tem versão desde novembro: aparece com semVersao e o texto certo', async () => {
    const r = await simular(async (c) => {
      const f = await novaFuncao(c, raiz, 'Função comum');
      const baixo = await novaGuarnicao(c, sb1, 'Ronda S');
      const cima = await novaGuarnicao(c, raiz, 'Ronda S');
      await comVersao(c, baixo, '2026-10-01', [f]);
      await comVersao(c, baixo, '2026-11-01', [f]);
      await comVersao(c, cima, '2026-11-01', [f]);
      await escalar(c, '2026-10-15', baixo, f);
      await escalar(c, '2026-11-15', baixo, f);
      return fundirNaTransacao(c, { decisoes: DECISOES, aplicar: true, esquema: 'public' });
    });
    expect(r.foraDaComposicao).toEqual([expect.objectContaining({ guarnicao: 'Ronda S', funcao: 'Função comum', alocacoes: 1, de: '2026-10-15', ate: '2026-10-15', semVersao: true })]);
    expect(r.relatorio).toMatch(/- "Ronda S" no CBMPE, função "Função comum": 1 alocação de 15\/10\/2026 a 15\/10\/2026 \(a guarnição que sobra não tem versão nessa data\)/);
  });

  it('acumuloFora: o acúmulo numa função que some da composição aparece com acumulo, e é contado', async () => {
    const r = await simular(async (c) => {
      const { lider, baixo } = await rondaB(c);
      // a alocação principal fica numa guarnição que não muda; o acúmulo aponta para a guarnição de baixo, com "Líder"
      const outra = await novaGuarnicao(c, raiz, 'Outra sem fusão');
      await comVersao(c, outra, '2026-11-01', [ids.socorrista!]);
      const principal = await escalar(c, '2027-01-24', outra, ids.socorrista!);
      await c.query('insert into alocacao_acumulo (alocacao_id, guarnicao_id, funcao_id) values ($1, $2, $3)', [principal, baixo, lider]);
      return fundirNaTransacao(c, { decisoes: DECISOES, aplicar: true, esquema: 'public' });
    });
    const grupo = r.foraDaComposicao.find((x) => x.guarnicao === 'Ronda B' && x.funcao === 'Líder');
    expect(grupo).toMatchObject({ alocacoes: 3, acumulos: 1, militares: 1, de: '2027-01-21', ate: '2027-01-24' });
    expect(r.relatorio).toMatch(/Líder": 3 alocações de 21\/01\/2027 a 24\/01\/2027, sendo 1 de acúmulo \(a composição que sobra não tem essa função\)/);
  });

  it('acumuloReapontado: depois de reapontado, o acúmulo é lido na guarnição que sobra (e na função que sobra)', async () => {
    await simular(async (c) => {
      const { lider, liderDeGuarnicao, baixo, cima } = await rondaB(c);
      const outra = await novaGuarnicao(c, raiz, 'Outra sem fusão 2');
      await comVersao(c, outra, '2026-11-01', [ids.socorrista!]);
      const principal = await escalar(c, '2027-01-25', outra, ids.socorrista!);
      await c.query('insert into alocacao_acumulo (alocacao_id, guarnicao_id, funcao_id) values ($1, $2, $3)', [principal, baixo, lider]);
      const exec = await executarFusoes(c, await planejarFusoes(c, comJunta(JUNTA_LIDER)));
      expect(exec.recusas.filter((r) => /Líder|Ronda B/.test(r.item))).toEqual([]);
      expect((await c.query<{ guarnicao_id: string; funcao_id: string }>('select guarnicao_id, funcao_id from alocacao_acumulo where alocacao_id = $1', [principal])).rows).toEqual([{ guarnicao_id: cima, funcao_id: liderDeGuarnicao }]);
      expect(await foraDaComposicao(c)).toEqual([]);
    });
  });

  it('versaoDesativada: a versão da guarnição que sobra, na data, está desativada (a tela não mostra as vagas dela): a alocação aparece, com o texto próprio', async () => {
    const r = await simular(async (c) => {
      const f = await novaFuncao(c, raiz, 'Função da desativada');
      const baixo = await novaGuarnicao(c, sb1, 'Ronda D');
      const cima = await novaGuarnicao(c, raiz, 'Ronda D');
      await comVersao(c, baixo, '2026-11-01', [f]);
      const v = await comVersao(c, cima, '2026-11-01', [f]);
      await c.query('update guarnicao_versao set ativa = false where id = $1', [v]);
      await escalar(c, '2027-01-26', baixo, f);
      return fundirNaTransacao(c, { decisoes: DECISOES, aplicar: true, esquema: 'public' });
    });
    expect(r.foraDaComposicao).toEqual([expect.objectContaining({ guarnicao: 'Ronda D', alocacoes: 1, semVersao: false, desativada: true })]);
    expect(r.relatorio).toMatch(/"Ronda D" no CBMPE, função "Função da desativada": 1 alocação de 26\/01\/2027 a 26\/01\/2027 \(a guarnição que sobra está desativada nessa data\)/);
  });

  it('conserto: a alocação que já estava fora (em "Líder", numa guarnição cuja composição só tem "Líder de Guarnição") passa a ficar dentro com a junção; o resumo conta, e nada bloqueia', async () => {
    const montarCaso = async (c: Consulta) => {
      const lider = await novaFuncao(c, sb1, 'Líder');
      const liderDeGuarnicao = await novaFuncao(c, raiz, 'Líder de Guarnição');
      const g = await novaGuarnicao(c, raiz, 'Ronda C');
      await comVersao(c, g, '2026-11-01', [liderDeGuarnicao]);
      await escalar(c, '2027-01-27', g, lider);
    };
    // sem a junção, ela continua fora (já estava): não bloqueia, mas o resumo diz
    const sem = await simular(async (c) => {
      await montarCaso(c);
      return fundirNaTransacao(c, { decisoes: DECISOES, aplicar: true, esquema: 'public' });
    });
    expect(sem.motivos).toEqual([]);
    expect(sem.relatorio).toContain('- 1 alocação que já estava fora da composição continua fora (não bloqueiam a gravação)');
    // com a junção, passa a ficar dentro
    const com = await simular(async (c) => {
      await montarCaso(c);
      return fundirNaTransacao(c, { decisoes: comJunta(JUNTA_LIDER), aplicar: true, esquema: 'public' });
    });
    expect(com.foraDaComposicao).toEqual([]);
    expect(com.motivos).toEqual([]);
    expect(com.relatorio).toContain('- 1 alocação que estava fora da composição passa a ficar dentro');
  });

  it('previaIgualDeHoje: sem junção e sem alocação nova fora, o relatório não ganha a seção das vagas e o motivo não aparece', async () => {
    const r = await rodar(DECISOES, true);
    expect(r.foraDaComposicao).toEqual([]);
    expect(r.motivos.some((m) => NOVO_MOTIVO.test(m))).toBe(false);
    expect(r.relatorio).not.toContain('## Militares escalados que ficam fora');
    expect(SEM_FORA).toBeTruthy();
  });

  it('gravaDeVerdade: o banco limpo, com a junção e tudo em ordem, grava e as alocações ficam na função que sobra', async () => {
    const { lider, liderDeGuarnicao } = await (async () => {
      const lider = await novaFuncao(banco, sb1, 'Líder');
      const liderDeGuarnicao = await novaFuncao(banco, raiz, 'Líder de Guarnição');
      const baixo = await novaGuarnicao(banco, sb1, 'Ronda B');
      const cima = await novaGuarnicao(banco, raiz, 'Ronda B');
      await comVersao(banco, baixo, '2026-11-01', [lider]);
      await comVersao(banco, cima, '2026-11-01', [liderDeGuarnicao]);
      await escalar(banco, '2027-01-21', baixo, lider);
      return { lider, liderDeGuarnicao };
    })();
    const sem = await fundirNoBanco(banco, { decisoes: DECISOES, aplicar: true, esquema: 'public' });
    expect(sem.gravou).toBe(false);
    expect(sem.motivos).toEqual([expect.stringMatching(NOVO_MOTIVO)]);
    expect((await banco.query('select 1 from funcao where id = $1', [lider])).rows).toHaveLength(1);
    const com = await fundirNoBanco(banco, { decisoes: comJunta(JUNTA_LIDER), aplicar: true, esquema: 'public' });
    expect(com.execucao.recusas).toEqual([]);
    expect(com.gravou).toBe(true);
    expect((await banco.query('select 1 from funcao where id = $1', [lider])).rows).toHaveLength(0);
    expect((await banco.query<{ funcao_id: string }>("select funcao_id from alocacao where data = '2027-01-21'")).rows).toEqual([{ funcao_id: liderDeGuarnicao }]);
  });
});

describe('a gravação apaga os testes antigos (6.305)', () => {
  const ERRO_DA_DATA = /"apagarAntesDe" tem de ser o primeiro dia de um mês que já começou \(ex\.: 2026-12-01\)\./;

  it('apagarAntesDeLido: o campo é lido, com os outros campos intactos', () => {
    expect(lerDecisoes({ mantem: [], apagarAntesDe: '2026-12-01' }).apagarAntesDe).toBe('2026-12-01');
    const junta = [{ cadastro: 'funcao', nome: 'A', em: 'B' }];
    expect(lerDecisoes({ mantem: [], junta, apagarAntesDe: '2026-12-01' })).toEqual({ mantem: [], junta, apagarAntesDe: '2026-12-01' });
  });

  it('apagarAntesDeAusente: sem o campo, o resultado é o de antes (sem a chave)', () => {
    const d = lerDecisoes({ mantem: [] });
    expect(d.apagarAntesDe).toBeUndefined();
    expect('apagarAntesDe' in d).toBe(false);
    expect(lerDecisoes({ mantem: [], apagarAntesDe: undefined })).toEqual({ mantem: [] });
  });

  it('apagarAntesDeInvalido: dia que não é o 1º, mês 13, texto, vazio, número e o mês que ainda não começou dão o erro com o texto da restrição', () => {
    const hoje = hojeRecife();
    const [ano, mes] = [Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7))];
    const seguinte = mes === 12 ? `${ano + 1}-01-01` : `${ano}-${String(mes + 1).padStart(2, '0')}-01`;
    for (const ruim of ['2026-12-15', '2026-13-01', '2026-00-01', 'dezembro', '', ' 2026-12-01', '2026-12-01 ', seguinte, 20261201, null, {}]) {
      expect(() => lerDecisoes({ mantem: [], apagarAntesDe: ruim }), String(ruim)).toThrow(ERRO_DA_DATA);
    }
  });

  it('apagarAntesDeDoMesCorrente: o 1º dia do mês corrente é aceito (apaga só o que é de antes dele)', () => {
    const doMes = `${hojeRecife().slice(0, 7)}-01`;
    expect(lerDecisoes({ mantem: [], apagarAntesDe: doMes }).apagarAntesDe).toBe(doMes);
  });
});

describe('a gravação apaga os testes antigos: o que se apaga e o relatório (6.305)', () => {
  const CORTE = '2026-12-01';
  const APAGA: Decisoes = { mantem: [], apagarAntesDe: CORTE };
  const rodar = (d: Decisoes, antes: (c: Consulta) => Promise<void> = async () => {}, depois?: (c: Consulta, r: Awaited<ReturnType<typeof fundirNaTransacao>>) => Promise<void>) =>
    simular(async (c) => {
      await antes(c);
      const r = await fundirNaTransacao(c, { decisoes: d, aplicar: true, esquema: 'public' });
      if (depois) await depois(c, r);
      return r;
    });
  const alocarEm = (c: Consulta, dia: string, g: string | null = null, f: string | null = null) =>
    inserir(c, 'alocacao', { militar_id: militar, escala_id: ids.plantao, unidade_id: sb1, servico_id: ids.saldo1, turno_id: ids.saldo1A, data: dia, guarnicao_id: g, funcao_id: f, origem: 'manual' });
  /** novembro: 3 alocações (uma com acúmulo e oferta no mural), 1 remoção e 1 permuta de 2 itens; dezembro: 2 alocações, 1 remoção e 1 permuta de 2 itens */
  const semear = async (c: Consulta) => {
    const n1 = await alocarEm(c, '2026-11-10');
    const n2 = await alocarEm(c, '2026-11-11');
    await alocarEm(c, '2026-11-12');
    await inserir(c, 'alocacao_acumulo', { alocacao_id: n1, guarnicao_id: ids.resgate1, funcao_id: ids.socorrista });
    await inserir(c, 'oferta_de_permuta', { alocacao_id: n2, motivo: 'teste do mural', publicada_por: militar });
    await inserir(c, 'remocao', { militar_id: militar, escala_id: ids.plantao, servico_id: ids.saldo1, turno_id: ids.saldo1A, data: '2026-11-20' });
    const d1 = await alocarEm(c, '2026-12-10');
    const d2 = await alocarEm(c, '2026-12-11');
    await inserir(c, 'remocao', { militar_id: militar, escala_id: ids.plantao, servico_id: ids.saldo1, turno_id: ids.saldo1A, data: '2026-12-20' });
    for (const [mes, a, b, numero] of [['2026-11-01', n1, n2, 1], ['2026-12-01', d1, d2, 2]] as const) {
      const permuta = await inserir(c, 'permuta', { mes, unidade_id: sb1, numero, ano: 2026, motivo: 'teste', situacao: 'autorizada', registrada_como: 'escalante' });
      for (const alocacaoId of [a, b]) {
        await inserir(c, 'permuta_item', { permuta_id: permuta, alocacao_id: alocacaoId, militar_original_id: militar, militar_novo_id: militar, data: mes, servico_id: ids.saldo1, turno_id: ids.saldo1A });
      }
    }
  };
  const contaEm = async (c: Consulta, tabela: string, where: string) => (await c.query<{ n: number }>(`select count(*)::int as n from ${tabela} where ${where}`)).rows[0]!.n;

  beforeAll(async () => {
    await montar();
    await banco.query('delete from cota where servico_id = $1', [ids.jes]);
    await banco.query("update turno set inicio = '20:00', fim = '08:00' where servico_id = $1 and letra = 'B'", [ids.saldo5]);
  }, 180000);

  it('previaNaoApaga: sem aplicar, o relatório conta o que sairia e o banco fica igual', async () => {
    await banco.transacao((tx) => semear(tx));
    const antes = { aloc: await conta('alocacao', "data < '2026-12-01'"), rem: await conta('remocao', "data < '2026-12-01'"), per: await conta('permuta', "mes < '2026-12-01'") };
    expect(antes).toEqual({ aloc: 3, rem: 1, per: 1 });
    const r = await fundirNoBanco(banco, { decisoes: APAGA, aplicar: false, esquema: 'public' });
    expect(r.gravou).toBe(false);
    expect(r.apagados).toEqual(expect.objectContaining({ antesDe: CORTE, alocacoes: 3, acumulos: 1, remocoes: 1, permutas: 1 }));
    expect(r.relatorio).toContain('## Apagado antes das fusões');
    expect(r.relatorio).toContain('Alocações de teste de antes de 01/12/2026, com o que depende delas.');
    expect(r.relatorio).toMatch(/- alocações: 3\n/);
    expect(r.relatorio).toMatch(/- acúmulos: 1/);
    expect(r.relatorio).toMatch(/- remoções: 1\n/);
    expect(r.relatorio).toMatch(/- permutas: 1/);
    expect(r.relatorio).toMatch(/- na 1ª SB, 11\/2026: 3 alocações/);
    expect(r.relatorio).toContain('- 3 alocações de teste de antes de 01/12/2026 seriam apagadas');
    expect(r.relatorio).toContain('Na prévia, nada disto é apagado de verdade.');
    expect(r.relatorio).toContain('0 alocações antes de 01/12/2026');
    expect({ aloc: await conta('alocacao', "data < '2026-12-01'"), rem: await conta('remocao', "data < '2026-12-01'"), per: await conta('permuta', "mes < '2026-12-01'") }).toEqual(antes);
    expect(await conta('alocacao_acumulo', 'true')).toBe(1);
    expect(await conta('oferta_de_permuta', 'true')).toBe(1);
    // a seção vem antes das fusões
    expect(r.relatorio.indexOf('## Apagado antes das fusões')).toBeLessThan(r.relatorio.indexOf('## Fusões'));
    await banco.transacao(async (tx) => {
      await tx.exec("delete from permuta_item where permuta_id in (select id from permuta where numero in (1, 2) and ano = 2026)");
      await tx.exec('delete from permuta where numero in (1, 2) and ano = 2026');
      await tx.exec("delete from alocacao where data < '2027-01-01'");
      await tx.exec("delete from remocao where data < '2027-01-01'");
    });
  });

  it('aplicarApaga: com aplicar, não sobra alocação, acúmulo, oferta, remoção, permuta nem item de novembro; o de dezembro fica', async () => {
    let depois = { alocNov: -1, acumulos: -1, ofertas: -1, remNov: -1, perNov: -1, itensNov: -1, alocDez: -1, remDez: -1, perDez: -1, itensDez: -1, itensSemAlocacao: -1 };
    const r = await rodar(APAGA, semear, async (c) => {
      await c.exec('set constraints all immediate');
      depois = {
        alocNov: await contaEm(c, 'alocacao', "data < '2026-12-01'"),
        acumulos: await contaEm(c, 'alocacao_acumulo', 'true'),
        ofertas: await contaEm(c, 'oferta_de_permuta', 'true'),
        remNov: await contaEm(c, 'remocao', "data < '2026-12-01'"),
        perNov: await contaEm(c, 'permuta', "mes < '2026-12-01'"),
        itensNov: await contaEm(c, 'permuta_item', "data < '2026-12-01'"),
        alocDez: await contaEm(c, 'alocacao', "data >= '2026-12-01' and data < '2027-01-01'"),
        remDez: await contaEm(c, 'remocao', "data >= '2026-12-01' and data < '2027-01-01'"),
        perDez: await contaEm(c, 'permuta', "mes = '2026-12-01'"),
        itensDez: await contaEm(c, 'permuta_item', "data = '2026-12-01'"),
        itensSemAlocacao: await contaEm(c, 'permuta_item', 'alocacao_id is null'),
      };
    });
    expect(r.execucao.recusas).toEqual([]);
    expect(r.gravou).toBe(true);
    expect(r.relatorio).toContain('- 3 alocações de teste de antes de 01/12/2026 apagadas');
    expect(r.relatorio).toContain('e as alocações de teste de antes de 01/12/2026 foram apagadas.');
    expect(depois).toEqual({ alocNov: 0, acumulos: 0, ofertas: 0, remNov: 0, perNov: 0, itensNov: 0, alocDez: 2, remDez: 1, perDez: 1, itensDez: 2, itensSemAlocacao: 0 });
  });

  it('apagadasNaoContamNasVagas: a alocação de novembro já fora da composição não vira "continua fora"; e a que as fusões deixariam fora não bloqueia', async () => {
    const fora = async (c: Consulta) => {
      // já fora antes das fusões (e nenhuma fusão toca nela): a função "Chefe" não está na composição da guarnição "Solta"
      const solta = await inserir(c, 'guarnicao', { unidade_id: raiz, nome: 'Solta' });
      const funcaoDaSolta = await inserir(c, 'funcao', { unidade_id: raiz, nome: 'Só da Solta' });
      const vSolta = await inserir(c, 'guarnicao_versao', { guarnicao_id: solta, vigencia_desde: '2026-11-01', ativa: true });
      await inserir(c, 'composicao', { guarnicao_versao_id: vSolta, funcao_id: funcaoDaSolta, minimo: 1, ordem: 1 });
      await alocarEm(c, '2026-11-15', solta, ids.chefe);
      // passaria a ficar fora com a fusão: "Líder" (1ª SB) sobe para o CBMPE e a guarnição de cima só tem "Líder de Guarnição"
      const lider = await inserir(c, 'funcao', { unidade_id: sb1, nome: 'Líder' });
      const liderDeGuarnicao = await inserir(c, 'funcao', { unidade_id: raiz, nome: 'Líder de Guarnição' });
      const baixo = await inserir(c, 'guarnicao', { unidade_id: sb1, nome: 'Ronda N' });
      const cima = await inserir(c, 'guarnicao', { unidade_id: raiz, nome: 'Ronda N' });
      for (const [g, f] of [[baixo, lider], [cima, liderDeGuarnicao]] as const) {
        const v = await inserir(c, 'guarnicao_versao', { guarnicao_id: g, vigencia_desde: '2026-11-01', ativa: true });
        await inserir(c, 'composicao', { guarnicao_versao_id: v, funcao_id: f, minimo: 1, ordem: 1 });
      }
      await alocarEm(c, '2026-11-16', baixo, lider);
    };
    const sem = await rodar(DECISOES, fora);
    expect(sem.motivos).toEqual([expect.stringMatching(/ficam? fora da composição da guarnição que sobra/)]);
    expect(sem.relatorio).toContain('- 1 alocação que já estava fora da composição continua fora');
    const com = await rodar({ ...DECISOES, apagarAntesDe: CORTE }, fora);
    expect(com.motivos).toEqual([]);
    expect(com.gravou).toBe(true);
    expect(com.foraDaComposicao).toEqual([]);
    expect(com.relatorio).not.toMatch(/continuam? fora/);
    // apagada antes da leitura das vagas, a alocação não aparece nem como "estava fora e passa a ficar dentro"
    expect(com.relatorio).not.toMatch(/passa(m)? a ficar dentro/);
    expect(com.relatorio).not.toContain('## Militares escalados que ficam fora');
    expect(com.apagados?.alocacoes).toBe(2);
  });

  it('recusada com --aplicar: o relatório diz que nada foi apagado (e não fala em prévia) e a linha do resumo diz "seriam apagadas"', async () => {
    const r = await rodar({ ...APAGA, junta: [{ cadastro: 'funcao', nome: 'Inexistente', em: 'Também inexistente' }] }, semear);
    expect(r.gravou).toBe(false);
    expect(r.relatorio).toContain('Nada disto foi apagado.');
    expect(r.relatorio).not.toContain('Na prévia, nada disto');
    expect(r.relatorio).toContain('seriam apagadas');
  });

  it('semCampoIgualDeHoje: sem apagarAntesDe, nada é apagado e o relatório não tem a seção, a linha do resumo nem a linha do fim', async () => {
    let restam = -1;
    const r = await rodar(DECISOES, semear, async (c) => {
      restam = await contaEm(c, 'alocacao', "data < '2026-12-01'");
    });
    expect(restam).toBe(3);
    expect(r.apagados).toBeUndefined();
    expect(r.relatorio).not.toContain('## Apagado antes das fusões');
    expect(r.relatorio).not.toContain('de teste de antes de');
    expect(r.relatorio).not.toMatch(/alocações? antes de/);
  });

  it('sem o que apagar: a data vale, as contagens são zero e a seção diz que não havia nada', async () => {
    const r = await rodar({ mantem: [], apagarAntesDe: '2020-01-01' });
    expect(r.apagados).toEqual({ antesDe: '2020-01-01', alocacoes: 0, acumulos: 0, remocoes: 0, permutas: 0, porUnidadeEMes: [] });
    expect(r.relatorio).toContain('## Apagado antes das fusões');
    expect(r.relatorio).toContain('Não havia nada de antes de 01/01/2020.');
  });

  it('a data é conferida também fora de lerDecisoes: uma data do futuro ou fora do formato não apaga nada', async () => {
    for (const ruim of ['2999-01-01', '2026-12-15', 'ontem']) {
      await expect(rodar({ mantem: [], apagarAntesDe: ruim }, semear), ruim).rejects.toThrow(/apagarAntesDe/);
    }
  });

  it('grava de verdade: com tudo em ordem, o commit apaga novembro (a permuta e os itens saem juntos, sem o gatilho dos dois itens reclamar)', async () => {
    await banco.transacao((tx) => semear(tx));
    const r = await fundirNoBanco(banco, { decisoes: APAGA, aplicar: true, esquema: 'public' });
    expect(r.motivos).toEqual([]);
    expect(r.gravou).toBe(true);
    expect(await conta('alocacao', "data < '2026-12-01'")).toBe(0);
    expect(await conta('remocao', "data < '2026-12-01'")).toBe(0);
    expect(await conta('permuta', "mes < '2026-12-01'")).toBe(0);
    expect(await conta('permuta_item', "data < '2026-12-01'")).toBe(0);
    expect(await conta('alocacao', "data >= '2026-12-01' and data < '2027-01-01'")).toBe(2);
    expect(await conta('permuta', "mes = '2026-12-01'")).toBe(1);
    expect(await conta('permuta_item', "data = '2026-12-01'")).toBe(2);
  });
});
