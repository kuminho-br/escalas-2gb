import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.145, Task 1: as duas travas do mural de permutas (a escolhida é uma só por oferta; a situação combina com o fechamento). Dados fictícios.
let api: ApiDeTeste;
let servico: string;
let turno: string;
let escala: string;
const militar: Record<string, string> = {};
const FECHADA_EM = '2026-12-08T15:00:00Z';

const alocar = (nome: string, data: string) => inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala, servico_id: servico, turno_id: turno, data, origem: 'manual' });
const ofertar = (alocacaoId: string, nome: string, extra: Record<string, unknown> = {}) => inserir(api.banco, 'oferta_de_permuta', { alocacao_id: alocacaoId, motivo: 'Consulta médica', publicada_por: militar[nome], ...extra });
const responder = (ofertaId: string, nome: string, alocacaoId: string, extra: Record<string, unknown> = {}) => inserir(api.banco, 'resposta_a_oferta', { oferta_id: ofertaId, militar_id: militar[nome], alocacao_id: alocacaoId, ...extra });
let numeroDaPermuta = 0;
/** Uma permuta de verdade (com os dois itens, que o banco confere no fim da transação), para a oferta fechada ter o que apontar. */
const permutar = (alocacaoA: string, alocacaoB: string): Promise<string> =>
  api.banco.transacao(async (tx) => {
    const p = await inserir(tx, 'permuta', { unidade_id: api.ids.secao, mes: '2026-12-01', numero: ++numeroDaPermuta, ano: 2026, motivo: 'Consulta médica', situacao: 'autorizada', registrada_como: 'gestor' });
    for (const [alocacaoId, de, novo] of [[alocacaoA, 'A', 'B'], [alocacaoB, 'B', 'A']] as const) {
      const a = (await tx.query<{ data: string }>("select to_char(data, 'YYYY-MM-DD') as data from alocacao where id = $1", [alocacaoId])).rows[0]!;
      await inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: alocacaoId, militar_original_id: militar[de], militar_novo_id: militar[novo], data: a.data, servico_id: servico, turno_id: turno });
    }
    return p;
  });
const arquivo = () => readFileSync(join(PASTA_MIGRACOES, '0088_mural_travas.sql'), 'utf8');

beforeAll(async () => {
  api = await montarApi();
  servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  turno = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '20:00' });
  escala = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'Ordinário', titulo: 'ORDINÁRIO', militares_doc: 'escalados', dias_doc: 'com_escalados', distribuicao: 'pre_escala', monta_blocos_voluntariado: true });
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala, servico]);
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  for (const [i, nome] of ['A', 'B', 'C'].entries()) militar[nome] = await inserir(api.banco, 'militar', { matricula: `100${880 + i}-${i}`, posto_grad_id: sd, nome_guerra: nome });
});
beforeEach(() => api.banco.exec('delete from resposta_a_oferta; delete from oferta_de_permuta; delete from permuta_item; delete from permuta; delete from alocacao'));
afterAll(async () => {
  await api.fechar();
});

describe('a migração 0088 (travas do mural)', () => {
  it('a 0088 roda duas vezes no mesmo banco', async () => {
    await api.banco.exec(arquivo());
    await api.banco.exec(arquivo());
  });

  it('duas respostas escolhidas na mesma oferta: o banco recusa (resposta_a_oferta_uma_escolhida)', async () => {
    const o = await ofertar(await alocar('A', '2026-12-02'), 'A');
    await responder(o, 'B', await alocar('B', '2026-12-03'), { escolhida: true });
    await expect(responder(o, 'C', await alocar('C', '2026-12-04'), { escolhida: true })).rejects.toThrow(/resposta_a_oferta_uma_escolhida/);
    // uma escolhida por oferta, e as outras respostas continuam livres; outra oferta tem a sua escolhida
    await responder(o, 'C', await alocar('C', '2026-12-05'));
    const outra = await ofertar(await alocar('A', '2026-12-06'), 'A');
    await responder(outra, 'B', await alocar('B', '2026-12-07'), { escolhida: true });
  });

  it('oferta fechada sem permuta_id: o banco recusa (oferta_de_permuta_situacao_coerente)', async () => {
    const a1 = await alocar('A', '2026-12-02');
    await expect(ofertar(a1, 'A', { situacao: 'fechada', fechada_em: FECHADA_EM })).rejects.toThrow(/oferta_de_permuta_situacao_coerente/);
    // fechada sem fechada_em, mesmo com permuta, também não
    const permuta = await permutar(a1, await alocar('B', '2026-12-03'));
    await expect(ofertar(a1, 'A', { situacao: 'fechada', permuta_id: permuta })).rejects.toThrow(/oferta_de_permuta_situacao_coerente/);
    // com os dois, o banco aceita
    await ofertar(a1, 'A', { situacao: 'fechada', fechada_em: FECHADA_EM, permuta_id: permuta });
  });

  it('oferta aberta com fechada_em: o banco recusa', async () => {
    const a1 = await alocar('A', '2026-12-02');
    await expect(ofertar(a1, 'A', { fechada_em: FECHADA_EM })).rejects.toThrow(/oferta_de_permuta_situacao_coerente/);
    const permuta = await permutar(a1, await alocar('B', '2026-12-03'));
    await expect(ofertar(a1, 'A', { permuta_id: permuta })).rejects.toThrow(/oferta_de_permuta_situacao_coerente/);
    await ofertar(a1, 'A');
  });

  it('retirada com fechada_em e sem permuta: o banco aceita; sem fechada_em ou com permuta, recusa', async () => {
    const a1 = await alocar('A', '2026-12-02');
    await ofertar(a1, 'A', { situacao: 'retirada', fechada_em: FECHADA_EM });
    await expect(ofertar(a1, 'A', { situacao: 'retirada' })).rejects.toThrow(/oferta_de_permuta_situacao_coerente/);
    const permuta = await permutar(a1, await alocar('B', '2026-12-03'));
    await expect(ofertar(a1, 'A', { situacao: 'retirada', fechada_em: FECHADA_EM, permuta_id: permuta })).rejects.toThrow(/oferta_de_permuta_situacao_coerente/);
  });

  describe('a conferência antes de criar as travas (Review Focus 5)', () => {
    const tirarAsTravas = () => api.banco.exec('alter table oferta_de_permuta drop constraint if exists oferta_de_permuta_situacao_coerente; drop index if exists resposta_a_oferta_uma_escolhida');

    it('situação incoerente já gravada: a migração para, diz quantas são e quais, e não cria nada', async () => {
      await tirarAsTravas();
      const a1 = await alocar('A', '2026-12-02');
      const a2 = await alocar('A', '2026-12-03');
      const sem = await ofertar(a1, 'A', { situacao: 'fechada', fechada_em: FECHADA_EM });
      const retiradaSemData = await ofertar(a2, 'A', { situacao: 'retirada' });
      const erro = await api.banco.exec(arquivo()).then(() => null, (e: Error) => e.message);
      expect(erro).toContain('2 ofertas de permuta');
      expect(erro).toContain(sem);
      expect(erro).toContain(retiradaSemData);
      expect((await api.banco.query("select 1 from pg_constraint where conname = 'oferta_de_permuta_situacao_coerente'")).rows).toHaveLength(0);
      // conserta as linhas e a migração segue
      await api.banco.query("update oferta_de_permuta set situacao = 'retirada', fechada_em = $2 where id = $1", [sem, FECHADA_EM]);
      await api.banco.query('update oferta_de_permuta set fechada_em = $2 where id = $1', [retiradaSemData, FECHADA_EM]);
      await api.banco.exec(arquivo());
      expect((await api.banco.query("select 1 from pg_constraint where conname = 'oferta_de_permuta_situacao_coerente'")).rows).toHaveLength(1);
    });

    it('oferta com duas respostas escolhidas já gravadas: a migração para e diz qual oferta', async () => {
      await tirarAsTravas();
      const o = await ofertar(await alocar('A', '2026-12-02'), 'A');
      await responder(o, 'B', await alocar('B', '2026-12-03'), { escolhida: true });
      const segunda = await responder(o, 'C', await alocar('C', '2026-12-04'), { escolhida: true });
      const erro = await api.banco.exec(arquivo()).then(() => null, (e: Error) => e.message);
      expect(erro).toContain('1 oferta com mais de uma resposta escolhida');
      expect(erro).toContain(o);
      expect((await api.banco.query("select 1 from pg_indexes where indexname = 'resposta_a_oferta_uma_escolhida'")).rows).toHaveLength(0);
      await api.banco.query('update resposta_a_oferta set escolhida = false where id = $1', [segunda]);
      await api.banco.exec(arquivo());
      expect((await api.banco.query("select 1 from pg_indexes where indexname = 'resposta_a_oferta_uma_escolhida'")).rows).toHaveLength(1);
    });
  });
});
