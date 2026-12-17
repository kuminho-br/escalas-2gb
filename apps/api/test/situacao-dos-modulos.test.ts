import { ID_DOS_MODULOS, SITUACAO_PADRAO, type ModuloNaConfiguracao, type ModulosDoEu } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { comUsuario } from '../src/banco/banco.ts';
import { noPedido } from '../src/banco/medidor.ts';
import { modulosDoEu as modulosDaConta, situacoesDosModulos } from '../src/modulos/situacao.ts';
import { URL_BASE, criarMilitar, entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.244.1: a situação dos módulos (publicado ou em desenvolvimento) e quem foi liberado. Nomes fictícios; o banco tem o espelho (o teste da migração no espelho).
let api: ApiDeTeste;
let militarComum: string;

// o `eu` já sabe se a conta é de administrador (pelos níveis dela): o teste diz o mesmo
const modulosDoEu = (c: Parameters<typeof modulosDaConta>[0], usuarioId: string) => modulosDaConta(c, usuarioId, usuarioId === api.usuarios.admin);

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
    expect(await modulosDoEu(api.banco, api.usuarios.admin)).toEqual({
      emDesenvolvimento: ['instrucoes', 'ocorrencias', 'laboratorio'],
      liberado: ['instrucoes', 'ocorrencias', 'laboratorio'],
    });
    await api.banco.query("insert into modulo_situacao (modulo, situacao) values ('instrucoes', 'publicado'), ('escalas', 'em_desenvolvimento')");
    expect(await modulosDoEu(api.banco, api.usuarios.admin)).toEqual({
      emDesenvolvimento: ['escalas', 'ocorrencias', 'laboratorio'],
      liberado: ['escalas', 'ocorrencias', 'laboratorio'],
    });
  });

  it('o liberado vê só o módulo dele, e só enquanto ele está em desenvolvimento', async () => {
    await api.banco.query("insert into modulo_liberado (modulo, militar_id) values ('instrucoes', $1), ('escalas', $1)", [militarComum]);
    expect(await modulosDoEu(api.banco, api.usuarios.semPapel)).toEqual({ emDesenvolvimento: ['instrucoes', 'ocorrencias', 'laboratorio'], liberado: ['instrucoes'] });
    // a liberação fica guardada: com o módulo publicado ela não vale (e a lista de quem vê só tem o que está em desenvolvimento)
    await api.banco.query("insert into modulo_situacao (modulo, situacao) values ('instrucoes', 'publicado')");
    expect(await modulosDoEu(api.banco, api.usuarios.semPapel)).toEqual({ emDesenvolvimento: ['ocorrencias', 'laboratorio'], liberado: [] });
  });

  it('o militar comum: liberado vazio', async () => {
    expect(await modulosDoEu(api.banco, api.usuarios.semPapel)).toEqual({ emDesenvolvimento: ['instrucoes', 'ocorrencias', 'laboratorio'], liberado: [] });
    // o gestor e o escalante não são administradores: sem linha, nada liberado
    expect((await modulosDoEu(api.banco, api.usuarios.gestorGb)).liberado).toEqual([]);
    expect((await modulosDoEu(api.banco, api.usuarios.escalante)).liberado).toEqual([]);
  });

  it('modulosDoEu faz no máximo duas consultas, para o administrador, o liberado e o comum, e as respostas não mudam', async () => {
    await api.banco.query("insert into modulo_liberado (modulo, militar_id) values ('instrucoes', $1)", [militarComum]);
    for (const quem of ['admin', 'semPapel', 'gestorGb'] as const) {
      const { resultado, medida } = await noPedido(() => modulosDaConta(api.banco, api.usuarios[quem], quem === 'admin'));
      // o banco de teste já mede as consultas de cada pedido (6.214)
      expect(medida.consultas, quem).toBeLessThanOrEqual(2);
      expect(medida.consultas, quem).toBeGreaterThan(0);
      expect(resultado, quem).toEqual(await modulosDoEu(api.banco, api.usuarios[quem]));
    }
    expect((await modulosDoEu(api.banco, api.usuarios.semPapel)).liberado).toEqual(['instrucoes']);
  });

  it('a lista de módulos do contrato é a mesma do check das duas tabelas (um id novo num lado só quebra aqui)', async () => {
    for (const tabela of ['modulo_situacao', 'modulo_liberado']) {
      const defs = (await api.banco.query<{ def: string }>(
        "select pg_get_constraintdef(c.oid) as def from pg_constraint c join pg_class t on t.oid = c.conrelid where t.relname = $1 and c.contype = 'c'",
        [tabela],
      )).rows.map((r) => r.def);
      const doModulo = defs.find((d) => d.includes("'escalas'"));
      expect(doModulo, tabela).toBeDefined();
      const ids = [...doModulo!.matchAll(/'([a-z-]+)'(?:::text)?/g)].map((m) => m[1]!);
      expect([...new Set(ids)].sort(), tabela).toEqual([...ID_DOS_MODULOS].sort());
    }
  });

  it('o banco recusa publicar o Laboratório, direto na tabela', async () => {
    await expect(api.banco.query("insert into modulo_situacao (modulo, situacao) values ('laboratorio', 'publicado')")).rejects.toThrow();
    await api.banco.query("insert into modulo_situacao (modulo, situacao) values ('laboratorio', 'em_desenvolvimento')");
    await expect(api.banco.query("update modulo_situacao set situacao = 'publicado' where modulo = 'laboratorio'")).rejects.toThrow();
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

describe('as rotas de Configurações e o eu (6.244.1)', () => {
  const lista = async () => {
    const r = await api.pedir('admin', 'GET', '/api/modulos');
    expect(r.status, await r.clone().text()).toBe(200);
    return (await r.json()) as ModuloNaConfiguracao[];
  };
  const erro = async (r: Response, status: number, frase?: string) => {
    expect(r.status, await r.clone().text()).toBe(status);
    if (frase) expect(((await r.json()) as { erro: string }).erro).toBe(frase);
  };
  const matriculaDoComum = () => api.banco.query<{ matricula: string }>('select matricula from militar where id = $1', [militarComum]).then((r) => r.rows[0]!.matricula);

  it('só o administrador: 403 para o gestor, o escalante e o comum, nas quatro rotas; sem login, 401', async () => {
    const rotas: [string, string, unknown][] = [
      ['GET', '/api/modulos', undefined],
      ['PUT', '/api/modulos/instrucoes/situacao', { situacao: 'publicado' }],
      ['POST', '/api/modulos/instrucoes/liberados', { matricula: await matriculaDoComum() }],
      ['DELETE', `/api/modulos/instrucoes/liberados/${militarComum}`, undefined],
    ];
    for (const quem of ['gestorGb', 'escalante', 'semPapel'] as const) {
      for (const [metodo, caminho, corpo] of rotas) await erro(await api.pedir(quem, metodo, caminho, corpo), 403);
    }
    for (const [metodo, caminho] of rotas) expect((await api.app.request(`${URL_BASE}${caminho}`, { method: metodo, headers: { Origin: URL_BASE } })).status, `${metodo} ${caminho}`).toBe(401);
    expect((await api.banco.query('select 1 from modulo_situacao')).rows).toHaveLength(0);
    expect((await api.banco.query('select 1 from modulo_liberado')).rows).toHaveLength(0);
  });

  it('a lista traz os nove módulos, com a situação em vigor, sem ninguém liberado', async () => {
    const l = await lista();
    expect(l.map((m) => m.modulo)).toEqual([...ID_DOS_MODULOS]);
    expect(l.map((m) => m.situacao)).toEqual(ID_DOS_MODULOS.map((m) => SITUACAO_PADRAO[m]));
    expect(l.every((m) => m.liberados.length === 0)).toBe(true);
  });

  it('o administrador muda a situação (204) e a lista e o eu acompanham; um módulo que não existe é 404', async () => {
    await erro(await api.pedir('admin', 'PUT', '/api/modulos/instrucoes/situacao', { situacao: 'publicado' }), 204);
    await erro(await api.pedir('admin', 'PUT', '/api/modulos/escalas/situacao', { situacao: 'em_desenvolvimento' }), 204);
    await erro(await api.pedir('admin', 'PUT', '/api/modulos/escalas/situacao', { situacao: 'em_desenvolvimento' }), 204);
    const l = await lista();
    expect(l.find((m) => m.modulo === 'instrucoes')!.situacao).toBe('publicado');
    expect(l.find((m) => m.modulo === 'escalas')!.situacao).toBe('em_desenvolvimento');
    expect((await api.banco.query('select 1 from modulo_situacao')).rows).toHaveLength(2);
    expect(await modulosDoEu(api.banco, api.usuarios.admin)).toMatchObject({ emDesenvolvimento: ['escalas', 'ocorrencias', 'laboratorio'] });
    // a gravação é auditada, em nome do administrador
    const aud = (await api.banco.query<{ usuario_id: string }>("select usuario_id from auditoria where tabela = 'modulo_situacao' order by id desc limit 1")).rows[0]!;
    expect(aud.usuario_id).toBe(api.usuarios.admin);
    await erro(await api.pedir('admin', 'PUT', '/api/modulos/quiz/situacao', { situacao: 'publicado' }), 404);
    await erro(await api.pedir('admin', 'PUT', '/api/modulos/configuracoes/situacao', { situacao: 'publicado' }), 404);
  });

  it('a situação inválida e o campo a mais são 400', async () => {
    await erro(await api.pedir('admin', 'PUT', '/api/modulos/escalas/situacao', { situacao: 'pronto' }), 400);
    await erro(await api.pedir('admin', 'PUT', '/api/modulos/escalas/situacao', { situacao: 'publicado', outro: 1 }), 400);
    await erro(await api.pedir('admin', 'PUT', '/api/modulos/escalas/situacao', {}), 400);
  });

  it('publicar o Laboratório: 400 com a frase, e nada é gravado; mantê-lo em desenvolvimento é aceito', async () => {
    await erro(await api.pedir('admin', 'PUT', '/api/modulos/laboratorio/situacao', { situacao: 'publicado' }), 400, 'O Laboratório fica sempre em desenvolvimento.');
    expect((await api.banco.query('select 1 from modulo_situacao')).rows).toHaveLength(0);
    await erro(await api.pedir('admin', 'PUT', '/api/modulos/laboratorio/situacao', { situacao: 'em_desenvolvimento' }), 204);
  });

  it('liberar uma matrícula que não existe: 404; liberar duas vezes: 409; tirar: 204', async () => {
    await erro(await api.pedir('admin', 'POST', '/api/modulos/instrucoes/liberados', { matricula: '000000-0' }), 404, 'Militar não encontrado.');
    const matricula = await matriculaDoComum();
    const r = await api.pedir('admin', 'POST', '/api/modulos/instrucoes/liberados', { matricula: `  ${matricula} ` });
    expect(r.status, await r.clone().text()).toBe(201);
    expect(await r.json()).toMatchObject({ militarId: militarComum, matricula, posto: 'SD', nomeGuerra: 'COMUM' });
    await erro(await api.pedir('admin', 'POST', '/api/modulos/instrucoes/liberados', { matricula }), 409, 'Esta matrícula já está liberada.');
    // a liberação é módulo a módulo: no outro módulo é uma liberação nova
    expect((await api.pedir('admin', 'POST', '/api/modulos/ocorrencias/liberados', { matricula })).status).toBe(201);
    expect((await lista()).find((m) => m.modulo === 'instrucoes')!.liberados).toEqual([{ militarId: militarComum, posto: 'SD', nomeGuerra: 'COMUM', matricula }]);
    expect(await modulosDoEu(api.banco, api.usuarios.semPapel)).toMatchObject({ liberado: ['instrucoes', 'ocorrencias'] });
    await erro(await api.pedir('admin', 'DELETE', `/api/modulos/instrucoes/liberados/${militarComum}`), 204);
    expect((await lista()).find((m) => m.modulo === 'instrucoes')!.liberados).toEqual([]);
    expect(await modulosDoEu(api.banco, api.usuarios.semPapel)).toMatchObject({ liberado: ['ocorrencias'] });
    // tirar quem já saiu, ou um id que não é id, não quebra
    await erro(await api.pedir('admin', 'DELETE', `/api/modulos/instrucoes/liberados/${militarComum}`), 204);
    await erro(await api.pedir('admin', 'DELETE', '/api/modulos/instrucoes/liberados/x'), 204);
    await erro(await api.pedir('admin', 'POST', '/api/modulos/quiz/liberados', { matricula }), 404);
    await erro(await api.pedir('admin', 'POST', '/api/modulos/instrucoes/liberados', { matricula: '   ' }), 400);
  });

  it('liberar uma matrícula sem conta ativa é aceito (201) e a resposta diz contaAtiva: false; com conta ativa, true (a tela avisa)', async () => {
    const liberar = async (matricula: string) => {
      const r = await api.pedir('admin', 'POST', '/api/modulos/instrucoes/liberados', { matricula });
      expect(r.status, await r.clone().text()).toBe(201);
      return (await r.json()) as { contaAtiva: boolean; matricula: string };
    };
    expect(await liberar(await matriculaDoComum())).toMatchObject({ contaAtiva: true });
    // um militar que ainda não entrou no sistema: sem conta
    await criarMilitar(api, { matricula: '100955-5', email: null, unidadeId: api.ids.secao });
    expect(await liberar('100955-5')).toMatchObject({ contaAtiva: false, matricula: '100955-5' });
    // a conta desativada também não vale: a liberação fica guardada, e vale quando a conta voltar
    await api.banco.query('delete from modulo_liberado');
    await api.banco.query('update usuario set ativo = false where id = $1', [api.usuarios.semPapel]);
    try {
      expect(await liberar(await matriculaDoComum())).toMatchObject({ contaAtiva: false });
    } finally {
      await api.banco.query('update usuario set ativo = true where id = $1', [api.usuarios.semPapel]);
    }
    expect((await lista()).find((m) => m.modulo === 'instrucoes')!.liberados.map((l) => l.matricula)).toEqual([await matriculaDoComum()]);
  });

  describe('o eu traz modulos', () => {
    let liberado: Pessoa;
    const eu = async (quem: 'admin' | 'semPapel' | 'gestorGb') => ((await (await api.pedir(quem, 'GET', '/api/eu')).json()) as { modulos: ModulosDoEu }).modulos;
    beforeAll(async () => {
      liberado = await entrarComo(api, { matricula: '100960-6', nome: 'LIBERADO' });
    });

    it('o administrador, o liberado e o comum, cada um com o seu', async () => {
      await api.banco.query("insert into modulo_liberado (modulo, militar_id) values ('ocorrencias', $1)", [liberado.militarId]);
      const todos = ['instrucoes', 'ocorrencias', 'laboratorio'];
      expect(await eu('admin')).toEqual({ emDesenvolvimento: todos, liberado: todos });
      expect(await eu('semPapel')).toEqual({ emDesenvolvimento: todos, liberado: [] });
      expect(await eu('gestorGb')).toEqual({ emDesenvolvimento: todos, liberado: [] });
      const doLiberado = (await (await liberado.pedir('GET', '/api/eu')).json()) as { modulos: ModulosDoEu };
      expect(doLiberado.modulos).toEqual({ emDesenvolvimento: todos, liberado: ['ocorrencias'] });
    });

    it('o eu do espelho (/api/lab/eu): modulos vazio, sem erro', async () => {
      // o espelho é do administrador e dos liberados (6.244.2)
      await api.banco.query("insert into modulo_liberado (modulo, militar_id) values ('laboratorio', $1)", [militarComum]);
      const perfis = (await (await api.pedir('semPapel', 'GET', '/api/laboratorio/perfis')).json()) as { perfilId: string }[];
      expect((await api.pedir('semPapel', 'PUT', '/api/laboratorio/perfil', { perfilId: perfis[0]!.perfilId })).status).toBe(200);
      const r = await api.pedir('semPapel', 'GET', '/api/lab/eu', undefined, { 'x-laboratorio': '1' });
      expect(r.status, await r.clone().text()).toBe(200);
      expect(((await r.json()) as { modulos: ModulosDoEu }).modulos).toEqual({ emDesenvolvimento: [], liberado: [] });
      await api.pedir('semPapel', 'DELETE', '/api/laboratorio/perfil');
    });
  });
});
