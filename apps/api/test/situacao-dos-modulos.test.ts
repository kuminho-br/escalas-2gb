import { ID_DOS_MODULOS, SITUACAO_PADRAO } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { comUsuario } from '../src/banco/banco.ts';
import { hojeRecife } from '../src/datas.ts';
import { modulosDoEu, situacoesDosModulos } from '../src/modulos/situacao.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.244.1: a situação dos módulos (publicado ou em desenvolvimento) e quem foi liberado. Nomes fictícios; o banco tem o espelho (o teste da migração no espelho).
let api: ApiDeTeste;
let militarComum: string;
const hoje = hojeRecife();

beforeAll(async () => {
  api = await montarApi(undefined, { espelho: true });
  militarComum = (await api.banco.query<{ militar_id: string }>('select militar_id from usuario where id = $1', [api.usuarios.semPapel])).rows[0]!.militar_id;
}, 120000);
afterAll(async () => {
  await api.fechar();
});
beforeEach(async () => {
  await api.banco.exec('delete from modulo_liberado; delete from modulo_situacao');
});

describe('a situação dos módulos (6.244.1)', () => {
  it('sem linha, vale o padrão', async () => {
    expect(await situacoesDosModulos(api.banco)).toEqual(SITUACAO_PADRAO);
    expect(Object.keys(SITUACAO_PADRAO)).toEqual([...ID_DOS_MODULOS]);
  });

  it('a linha vence o padrão', async () => {
    await api.banco.query("insert into modulo_situacao (modulo, situacao) values ('instrucoes', 'publicado'), ('escalas', 'em_desenvolvimento')");
    expect(await situacoesDosModulos(api.banco)).toEqual({ ...SITUACAO_PADRAO, instrucoes: 'publicado', escalas: 'em_desenvolvimento' });
  });

  it('o banco recusa um módulo fora da lista e uma situação que não existe', async () => {
    await expect(api.banco.query("insert into modulo_situacao (modulo, situacao) values ('quiz', 'publicado')")).rejects.toThrow();
    await expect(api.banco.query("insert into modulo_situacao (modulo, situacao) values ('escalas', 'pronto')")).rejects.toThrow();
    await expect(api.banco.query("insert into modulo_liberado (modulo, militar_id) values ('configuracoes', $1)", [militarComum])).rejects.toThrow();
  });

  it('o administrador vê todos os em desenvolvimento', async () => {
    expect(await modulosDoEu(api.banco, api.usuarios.admin, hoje)).toEqual({
      emDesenvolvimento: ['instrucoes', 'ocorrencias', 'laboratorio'],
      liberado: ['instrucoes', 'ocorrencias', 'laboratorio'],
    });
    await api.banco.query("insert into modulo_situacao (modulo, situacao) values ('instrucoes', 'publicado'), ('escalas', 'em_desenvolvimento')");
    expect(await modulosDoEu(api.banco, api.usuarios.admin, hoje)).toEqual({
      emDesenvolvimento: ['escalas', 'ocorrencias', 'laboratorio'],
      liberado: ['escalas', 'ocorrencias', 'laboratorio'],
    });
  });

  it('o liberado vê só o módulo dele, e só enquanto ele está em desenvolvimento', async () => {
    await api.banco.query("insert into modulo_liberado (modulo, militar_id) values ('instrucoes', $1), ('escalas', $1)", [militarComum]);
    expect(await modulosDoEu(api.banco, api.usuarios.semPapel, hoje)).toEqual({ emDesenvolvimento: ['instrucoes', 'ocorrencias', 'laboratorio'], liberado: ['instrucoes'] });
    // a liberação fica guardada: com o módulo publicado ela não vale (e a lista de quem vê só tem o que está em desenvolvimento)
    await api.banco.query("insert into modulo_situacao (modulo, situacao) values ('instrucoes', 'publicado')");
    expect(await modulosDoEu(api.banco, api.usuarios.semPapel, hoje)).toEqual({ emDesenvolvimento: ['ocorrencias', 'laboratorio'], liberado: [] });
  });

  it('o militar comum: liberado vazio', async () => {
    expect(await modulosDoEu(api.banco, api.usuarios.semPapel, hoje)).toEqual({ emDesenvolvimento: ['instrucoes', 'ocorrencias', 'laboratorio'], liberado: [] });
    // o gestor e o escalante não são administradores: sem linha, nada liberado
    expect((await modulosDoEu(api.banco, api.usuarios.gestorGb, hoje)).liberado).toEqual([]);
    expect((await modulosDoEu(api.banco, api.usuarios.escalante, hoje)).liberado).toEqual([]);
  });

  it('a auditoria grava as duas tabelas', async () => {
    const antes = (await api.banco.query<{ n: string }>('select coalesce(max(id), 0)::text as n from auditoria')).rows[0]!.n;
    await comUsuario(api.banco, api.usuarios.admin, async (tx) => {
      await tx.query("insert into modulo_situacao (modulo, situacao, mudado_por) values ('instrucoes', 'publicado', $1)", [api.usuarios.admin]);
      await tx.query("update modulo_situacao set situacao = 'em_desenvolvimento' where modulo = 'instrucoes'");
      await tx.query("insert into modulo_liberado (modulo, militar_id, liberado_por) values ('ocorrencias', $1, $2)", [militarComum, api.usuarios.admin]);
    });
    await comUsuario(api.banco, api.usuarios.admin, (tx) => tx.query("delete from modulo_liberado where modulo = 'ocorrencias'"));
    const linhas = (await api.banco.query<{ tabela: string; acao: string; registro_id: string; usuario_id: string | null }>(
      "select tabela, acao, registro_id, usuario_id from auditoria where id > $1 and tabela in ('modulo_situacao', 'modulo_liberado') order by id",
      [antes],
    )).rows;
    expect(linhas.map((l) => `${l.tabela}:${l.acao}`)).toEqual(['modulo_situacao:insert', 'modulo_situacao:update', 'modulo_liberado:insert', 'modulo_liberado:delete']);
    expect(linhas.every((l) => l.registro_id && l.usuario_id === api.usuarios.admin)).toBe(true);
    // o registro da liberação é o da própria linha: o da inserção e o da exclusão são o mesmo
    expect(linhas[2]!.registro_id).toBe(linhas[3]!.registro_id);
  });

  it('a migração passa no espelho: as tabelas existem em laboratorio, vazias', async () => {
    const tabelas = (await api.banco.query<{ table_name: string }>(
      "select table_name from information_schema.tables where table_schema = 'laboratorio' and table_name in ('modulo_situacao', 'modulo_liberado') order by 1",
    )).rows.map((t) => t.table_name);
    expect(tabelas).toEqual(['modulo_liberado', 'modulo_situacao']);
    expect((await api.banco.query('select 1 from laboratorio.modulo_situacao')).rows).toHaveLength(0);
    expect((await api.banco.query('select 1 from laboratorio.modulo_liberado')).rows).toHaveLength(0);
  });
});
