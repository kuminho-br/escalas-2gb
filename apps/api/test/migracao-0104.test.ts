import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comUsuario, type Consulta } from '../src/banco/banco.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { lerRegistro, registrar } from '../src/registro.ts';
import { inserir } from './banco-teste.ts';
import { criarMilitar, montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.191, Tarefa 1: o registro guarda a ordem em que as linhas foram gravadas, e o gatilho do voluntariado pega a mesma trava da gravação (`travarMes`). Dados fictícios (D7).
let api: ApiDeTeste;
let seq = 0;
let servico: string;
let turno: string;
let noite: { servico: string; turno: string };
const D = somarDias(hojeRecife(), 10);

const militarNovo = () => {
  seq++;
  return criarMilitar(api, { matricula: `10${7500 + seq}-${seq % 10}`, email: null, unidadeId: api.ids.secao });
};
async function servicoCom(nome: string, inicio: string, fim: string) {
  const s = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo: 'ordinario', cor: '#2F8F5B', sem_escala: true, considera_voluntariado: false });
  return { servico: s, turno: await inserir(api.banco, 'turno', { servico_id: s, letra: 'A', inicio, fim }) };
}
/** A trava do voluntariado do militar no mês (a chave de `travarMes`) está presa nesta transação? */
const travada = async (tx: Consulta, militarId: string, mes: string): Promise<boolean> =>
  (
    await tx.query("select 1 from pg_locks where locktype = 'advisory' and objsubid = 1 and objid::bigint = (hashtext($1)::bigint & 4294967295)", [`voluntariado:${militarId}:${mes}`])
  ).rows.length > 0;

beforeAll(async () => {
  api = await montarApi();
  ({ servico, turno } = await servicoCom('Trava Teste', '08:00', '16:00'));
  noite = await servicoCom('Trava Noite', '20:00', '08:00');
});
afterAll(async () => {
  await api.fechar();
});

describe('migração 0104', () => {
  it('roda duas vezes no mesmo banco', async () => {
    const sql = readFileSync(join(PASTA_MIGRACOES, '0104_acabamentos_do_voluntariado.sql'), 'utf8');
    await api.banco.exec(sql);
    await api.banco.exec(sql);
  });

  it('linhas gravadas na mesma transação saem do mais novo para o mais velho, na ordem da gravação (Review Focus 1)', async () => {
    const militarId = await militarNovo();
    const mes = D.slice(0, 7);
    await api.banco.transacao(async (tx) => {
      for (let n = 0; n < 8; n++) await registrar(tx, { usuarioId: api.usuarios.escalante, unidadeId: api.ids.secao, tipo: 'voluntariado_corrigido', militarId, mes, data: D, antes: [], depois: [{ data: D, inicio: `0${n}:00`, fim: `0${n + 1}:00` }] });
    });
    const linhas = await lerRegistro(api.banco, { militarId, mes, tipo: 'voluntariado_corrigido' });
    expect(linhas.map((l) => (l.depois as { inicio: string }[])[0]!.inicio)).toEqual(['07:00', '06:00', '05:00', '04:00', '03:00', '02:00', '01:00', '00:00']);
    // e a hora é a de cada linha, não a do começo da transação
    expect((await api.banco.query<{ d: string }>("select pg_get_expr(d.adbin, d.adrelid) as d from pg_attrdef d join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum where a.attrelid = 'registro_de_alteracao'::regclass and a.attname = 'em'")).rows[0]!.d).toContain('clock_timestamp');
  });

  it('escalar num serviço que não considera o voluntariado pega a trava do militar no mês, e a do mês seguinte no turno que vira o mês (Review Focus 2)', async () => {
    const militarId = await militarNovo();
    await comUsuario(api.banco, api.usuarios.escalante, async (tx) => {
      expect(await travada(tx, militarId, D.slice(0, 7))).toBe(false);
      await inserir(tx, 'alocacao', { militar_id: militarId, servico_id: servico, turno_id: turno, data: D, unidade_id: api.ids.secao, origem: 'manual' });
      expect(await travada(tx, militarId, D.slice(0, 7))).toBe(true);
    });
    // o último dia do mês de D: o turno da noite entra no mês seguinte
    const seguinte = somarDias(`${D.slice(0, 7)}-01`, 32).slice(0, 7);
    const virada = somarDias(`${seguinte}-01`, -1);
    await comUsuario(api.banco, api.usuarios.escalante, async (tx) => {
      await inserir(tx, 'alocacao', { militar_id: militarId, servico_id: noite.servico, turno_id: noite.turno, data: virada, unidade_id: api.ids.secao, origem: 'manual' });
      expect(await travada(tx, militarId, virada.slice(0, 7))).toBe(true);
      expect(await travada(tx, militarId, seguinte)).toBe(true);
    });
  });

  it('lançar a prévia trava também quem ainda não tem marca: uma gravação em andamento não passa despercebida (Review Focus 2)', async () => {
    const militarId = await militarNovo();
    const escala = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'Trava Prévia', titulo: 'Escala', militares_doc: 'todos', dias_doc: 'todos' });
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala, servico]);
    await inserir(api.banco, 'alocacao', { militar_id: militarId, escala_id: escala, servico_id: servico, turno_id: turno, data: D, unidade_id: api.ids.secao, origem: 'manual' });
    await comUsuario(api.banco, api.usuarios.escalante, async (tx) => {
      expect(await travada(tx, militarId, D.slice(0, 7))).toBe(false);
      await inserir(tx, 'escala_estado', { escala_id: escala, unidade_id: api.ids.secao, mes: `${D.slice(0, 7)}-01`, estado: 'previa' });
      expect(await travada(tx, militarId, D.slice(0, 7))).toBe(true);
    });
  });
});
