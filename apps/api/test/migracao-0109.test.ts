import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bancoPglite } from '../src/banco/pglite.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import type { Banco } from '../src/banco/banco.ts';
import { inserir, migrarReal as migrar } from './banco-teste.ts';

// 6.210.1: as tabelas do registro de ocorrências. Um banco só (a memória da máquina de teste é curta). Dados fictícios.
async function migrarAte(banco: Banco, limite: string) {
  const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < limite)) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
  await migrar(banco, pasta);
}
let banco: Banco;
const ids: Record<string, string> = {};
const um = async <T extends Record<string, unknown>>(sql: string, p: unknown[] = []) => (await banco.query<T>(sql, p)).rows[0]!;
const motivos = async () => (await banco.query<{ nome: string; conta_no_mapa: string; linha_no_mapa: string | null; exige_classificacao: boolean }>('select nome, conta_no_mapa, linha_no_mapa, exige_classificacao from ocorrencia_motivo order by nome')).rows;
const ocorrencia = (extra: Record<string, unknown> = {}) =>
  inserir(banco, 'ocorrencia', { unidade_id: ids.unidade, codigo_ibge: '2600001', natureza_id: ids.natureza, acionada_em: '2027-03-10T12:00:00Z', dia_de_servico: '2027-03-10', turno_do_mapa: 1, registrada_por: ids.usuario, ...extra });

beforeAll(async () => {
  banco = await bancoPglite();
  await migrarAte(banco, '0109');
});
afterAll(async () => {
  await banco.fechar();
});

describe('migração 0109: o registro de ocorrências', () => {
  it('cria as tabelas com auditoria e os seis motivos; a segunda execução do arquivo não os repete', async () => {
    await migrarAte(banco, '0137'); // 9.1.1: o banco de antes da 0137, onde a tabela do modelo ainda é `guarnicao`
    const tabelas = ['ocorrencia_natureza', 'ocorrencia_grupo', 'ocorrencia_subgrupo', 'ocorrencia_motivo', 'municipio', 'ocorrencia_area_de_atendimento', 'despachante_habilitado', 'despacho_assumido', 'guarnicao_baixa', 'ocorrencia', 'ocorrencia_andamento', 'ocorrencia_empenho', 'ocorrencia_empenho_militar'];
    const comAuditoria = (await banco.query<{ t: string }>("select tgrelid::regclass::text as t from pg_trigger where tgname = 'auditoria_registro' and tgrelid::regclass::text = any($1)", [tabelas])).rows.map((r) => r.t);
    expect(comAuditoria.sort()).toEqual([...tabelas].sort());
    const esperado = [
      { nome: 'Anulada', conta_no_mapa: 'nao_conta', linha_no_mapa: null, exige_classificacao: false },
      { nome: 'Atendida', conta_no_mapa: 'pela_natureza', linha_no_mapa: null, exige_classificacao: true },
      { nome: 'Cancelada', conta_no_mapa: 'linha_propria', linha_no_mapa: 'Cancelada', exige_classificacao: false },
      { nome: 'Destaque', conta_no_mapa: 'linha_propria', linha_no_mapa: 'Destaque', exige_classificacao: false },
      { nome: 'Sem atuação', conta_no_mapa: 'linha_propria', linha_no_mapa: 'Sem atuação', exige_classificacao: false },
      { nome: 'Trote', conta_no_mapa: 'linha_propria', linha_no_mapa: 'Trote', exige_classificacao: false },
    ];
    expect(await motivos()).toEqual(esperado);
    await banco.query("update ocorrencia_motivo set nome = 'Trote (ligação falsa)' where nome = 'Trote'");
    await banco.exec(readFileSync(join(PASTA_MIGRACOES, '0109_ocorrencias.sql'), 'utf8'));
    expect(await motivos()).toHaveLength(6);
  });

  it('o tipo Grupamento reúne as ocorrências e o tipo Seção as atende; os outros, não (a regra lê a marca, não o tipo)', async () => {
    const { rows } = await banco.query<{ codigo: string; reune: boolean; atende: boolean }>('select codigo, reune_ocorrencias as reune, atende_ocorrencias as atende from tipo_unidade where reune_ocorrencias or atende_ocorrencias order by codigo');
    expect(rows).toEqual([{ codigo: 'grupamento', reune: true, atende: false }, { codigo: 'secao', reune: false, atende: true }]);
  });

  it('as marcas novas nascem desligadas, e a competência aceita o assunto Ocorrências', async () => {
    ids.unidade = (await um<{ id: string }>('select id from unidade limit 1')).id;
    ids.funcao = await inserir(banco, 'funcao', { unidade_id: ids.unidade, nome: 'F' });
    ids.guarnicao = await inserir(banco, 'guarnicao', { unidade_id: ids.unidade, nome: 'G' });
    expect(await um('select despacha_ocorrencias, chefe_da_guarnicao from funcao where id = $1', [ids.funcao])).toEqual({ despacha_ocorrencias: false, chefe_da_guarnicao: false });
    expect(await um('select atua_em_qualquer_lugar from unidade where id = $1', [ids.unidade])).toEqual({ atua_em_qualquer_lugar: false });
    await inserir(banco, 'guarnicao_versao', { guarnicao_id: ids.guarnicao, vigencia_desde: '2027-01-01', telefone_funcional: '(81) 90000-0000' });
    await inserir(banco, 'competencia', { unidade_id: ids.unidade, assunto: 'ocorrencias', alcance_unidade_id: ids.unidade, desde: '2027-01-01' });
    await expect(inserir(banco, 'competencia', { unidade_id: ids.unidade, assunto: 'outro', alcance_unidade_id: ids.unidade, desde: '2028-01-01' })).rejects.toMatchObject({ code: '23514' });
  });

  it('a ocorrência: finalizada tem motivo e hora, o encerramento não é antes do acionamento, e a posição vai inteira', async () => {
    const posto = (await um<{ id: string }>('select id from posto_grad limit 1')).id;
    ids.militar = await inserir(banco, 'militar', { matricula: '110120-6', posto_grad_id: posto, nome_guerra: 'FICTICIO', de_teste: true });
    ids.usuario = await inserir(banco, 'usuario', { nome: 'F', email: 'f109@exemplo.test', militar_id: ids.militar });
    ids.natureza = await inserir(banco, 'ocorrencia_natureza', { nome: 'Incêndio' });
    await inserir(banco, 'municipio', { codigo_ibge: '2600001', nome: 'Vila Fictícia' });
    ids.ocorrencia = await ocorrencia();
    ids.motivo = (await um<{ id: string }>("select id from ocorrencia_motivo where nome = 'Atendida'")).id;
    await expect(ocorrencia({ estado: 'finalizada' })).rejects.toMatchObject({ code: '23514' });
    await expect(ocorrencia({ estado: 'finalizada', motivo_id: ids.motivo, encerrada_em: '2027-03-10T11:00:00Z' })).rejects.toMatchObject({ code: '23514' });
    await expect(ocorrencia({ latitude: -8 })).rejects.toMatchObject({ code: '23514' });
    await expect(ocorrencia({ area_atingida: 10, area_unidade: 'km' })).rejects.toMatchObject({ code: '23514' });
    await ocorrencia({ estado: 'finalizada', motivo_id: ids.motivo, encerrada_em: '2027-03-10T13:00:00Z', latitude: -8, longitude: -35 });
  });

  it('o andamento não se altera nem se apaga', async () => {
    const id = await inserir(banco, 'ocorrencia_andamento', { ocorrencia_id: ids.ocorrencia, quando: '2027-03-10T12:10:00Z', registrado_por: ids.usuario, situacao: 'Fogo controlado' });
    await expect(banco.query("update ocorrencia_andamento set situacao = 'x' where id = $1", [id])).rejects.toThrow('O andamento não se altera nem se apaga.');
    await expect(banco.query('delete from ocorrencia_andamento where id = $1', [id])).rejects.toThrow('O andamento não se altera nem se apaga.');
  });

  it('uma guarnição uma vez por ocorrência, um habilitado vigente por unidade e uma baixa aberta por guarnição', async () => {
    const empenho = { ocorrencia_id: ids.ocorrencia, guarnicao_id: ids.guarnicao, empenhada_em: '2027-03-10T12:01:00Z', empenhada_por: ids.usuario };
    await inserir(banco, 'ocorrencia_empenho', empenho);
    await expect(inserir(banco, 'ocorrencia_empenho', empenho)).rejects.toMatchObject({ code: '23505' });
    const habilitado = { unidade_id: ids.unidade, militar_id: ids.militar, incluido_por: ids.usuario };
    const primeiro = await inserir(banco, 'despachante_habilitado', habilitado);
    await expect(inserir(banco, 'despachante_habilitado', habilitado)).rejects.toMatchObject({ code: '23505' });
    await banco.query('update despachante_habilitado set tirado_em = now(), tirado_por = $2 where id = $1', [primeiro, ids.usuario]);
    await inserir(banco, 'despachante_habilitado', habilitado);
    const baixa = { guarnicao_id: ids.guarnicao, motivo: 'Pneu', marcada_por: ids.usuario };
    await inserir(banco, 'guarnicao_baixa', baixa);
    await expect(inserir(banco, 'guarnicao_baixa', baixa)).rejects.toMatchObject({ code: '23505' });
  });
});
