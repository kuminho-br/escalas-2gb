import { readdirSync } from 'node:fs';
import type { DatabaseConnection, Dialect, Driver } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { criarAuth } from '../src/auth.ts';
import type { Banco } from '../src/banco/banco.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { montarApi, SEGREDO_DE_TESTE, SENHA, URL_BASE, type ApiDeTeste } from './apoio-api.ts';

// 6.213: a checagem do schema, uma vez por instância e sem ler o que não precisa. O egress do banco mostrou uma leitura de 720 linhas do catálogo (`pg_attribute`), cerca de 7 mil vezes: é a conferência de
// schema do Better Auth (`@better-auth/kysely-adapter`, `findSchemaProblems`, chamada por `ctx.checkSchema()` no primeiro pedido de autenticação de cada instância; desligada por `advanced.database.validateSchema: false`).
const reais = readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql')).sort();
let api: ApiDeTeste;

/** O mesmo dialeto, anotando todo SQL que passa pela conexão do Kysely (é por onde o Better Auth fala com o banco). */
function espiando(dialeto: Dialect, sqls: string[]): Dialect {
  const anotadas = new WeakSet<DatabaseConnection>();
  return {
    createAdapter: () => dialeto.createAdapter(),
    createQueryCompiler: () => dialeto.createQueryCompiler(),
    createIntrospector: (db) => dialeto.createIntrospector(db),
    createDriver: (): Driver => {
      const motorista = dialeto.createDriver();
      return {
        init: () => motorista.init(),
        destroy: () => motorista.destroy(),
        beginTransaction: (c, s) => motorista.beginTransaction(c, s),
        commitTransaction: (c) => motorista.commitTransaction(c),
        rollbackTransaction: (c) => motorista.rollbackTransaction(c),
        releaseConnection: (c) => motorista.releaseConnection(c),
        acquireConnection: async (): Promise<DatabaseConnection> => {
          // a conexão é a mesma (o driver confere a identidade dela ao devolver): só o `executeQuery` ganha a anotação
          const c = await motorista.acquireConnection();
          if (!anotadas.has(c)) {
            anotadas.add(c);
            const original = c.executeQuery.bind(c);
            c.executeQuery = (q) => (sqls.push(q.sql), original(q));
          }
          return c;
        },
      };
    },
  };
}

beforeAll(async () => {
  api = await montarApi();
});
afterAll(() => api.fechar());

describe('a conferência de schema do Better Auth', () => {
  it('não lê o catálogo do banco (pg_attribute) em nenhum pedido de autenticação', async () => {
    const sqls: string[] = [];
    const banco = { ...api.banco, dialeto: espiando(api.banco.dialeto, sqls) } as Banco;
    const auth = criarAuth({ banco, segredo: SEGREDO_DE_TESTE, urlBase: URL_BASE });
    await auth.api.getSession({ headers: new Headers() });
    // um pedido que de fato fala com o banco: serve de prova de que a espia enxerga o que o Better Auth envia
    await auth.api.signInEmail({ body: { email: 'admin@exemplo.test', password: SENHA } });
    await auth.api.getSession({ headers: new Headers() });
    expect(sqls.some((s) => /"usuario"/.test(s))).toBe(true);
    expect(sqls.filter((s) => /pg_attribute|pg_catalog/.test(s))).toEqual([]);
  });
});

describe('a conferência das migrações na partida', () => {
  it('confere uma vez por instância e lê uma linha só quando o banco está em dia (não a lista inteira)', async () => {
    const lidas: number[] = [];
    const banco: Banco = {
      ...api.banco,
      query: async (sql, params) => {
        const r = await api.banco.query(sql, params);
        if (sql.includes('migracao_aplicada')) lidas.push(r.rows.length);
        return r;
      },
    } as Banco;
    const app = criarApp({ banco, migracoesEsperadas: reais });
    for (const caminho of ['/api/sistema/a', '/api/sistema/b', '/api/sistema/c']) await app.request(caminho);
    expect(lidas).toEqual([1]);
  });
});
