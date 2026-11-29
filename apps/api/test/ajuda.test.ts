import { CHAVES_DE_AJUDA, ROTULO_DA_AJUDA, type TextoDeAjuda } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TEXTOS_INICIAIS } from '../src/ajuda/textos-iniciais.ts';
import { montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';

// 6.91, Tarefa 1: os textos de ajuda por unidade e chave, com a herança de cima e o texto inicial do sistema. Dados fictícios (D7).
let api: ApiDeTeste;
const ajuda = (u: string) => `/api/unidades/${u}/ajuda`;
const ler = async (quem: Quem, u: string): Promise<TextoDeAjuda[]> => {
  const r = await api.pedir(quem, 'GET', ajuda(u));
  expect(r.status).toBe(200);
  return r.json();
};
const daChave = (lista: TextoDeAjuda[], chave: string) => lista.find((t) => t.chave === chave)!;
const gravar = (quem: Quem, u: string, chave: string, texto: unknown) => api.pedir(quem, 'PUT', `${ajuda(u)}/${chave}`, { texto });
const linhas = async () => (await api.banco.query<{ n: number }>('select count(*)::int as n from ajuda_texto')).rows[0]!.n;

beforeAll(async () => {
  api = await montarApi();
});
beforeEach(async () => {
  await api.banco.query('delete from ajuda_texto');
});
afterAll(async () => {
  await api.fechar();
});

describe('os textos de ajuda (GET /unidades/:u/ajuda)', () => {
  it('sem nenhum texto gravado, vale o inicial: uma entrada por chave, na ordem da lista, com o rótulo', async () => {
    const lista = await ler('escalante', api.ids.secao);
    expect(lista.map((t) => t.chave)).toEqual([...CHAVES_DE_AJUDA]);
    expect(CHAVES_DE_AJUDA).toHaveLength(14);
    for (const t of lista) {
      expect(t).toMatchObject({ rotulo: ROTULO_DA_AJUDA[t.chave], texto: TEXTOS_INICIAIS[t.chave], origem: 'inicial', deQuem: null });
    }
  });

  it('o texto da corporação vale para as unidades de baixo, e diz de quem vem', async () => {
    expect((await gravar('admin', api.ids.raiz, 'grade', 'Texto da corporação.')).status).toBe(200);
    const t = daChave(await ler('escalante', api.ids.secao), 'grade');
    expect(t).toMatchObject({ texto: 'Texto da corporação.', origem: 'herdada' });
    expect(t.deQuem).toMatchObject({ id: api.ids.raiz });
    expect(t.deQuem!.sigla).toBeTruthy();
    // as outras chaves seguem com o texto inicial
    expect(daChave(await ler('escalante', api.ids.secao), 'cotas').origem).toBe('inicial');
  });

  it('o texto da própria unidade vence o de cima, e o do meio vale para as de baixo', async () => {
    await gravar('admin', api.ids.raiz, 'grade', 'De cima.');
    await gravar('gestorGb', api.ids.gb, 'grade', 'Do grupamento.');
    expect(daChave(await ler('escalante', api.ids.secao), 'grade')).toMatchObject({ texto: 'Do grupamento.', origem: 'herdada', deQuem: { id: api.ids.gb } });
    await gravar('gestorGb', api.ids.secao, 'grade', 'Da seção.');
    expect(daChave(await ler('escalante', api.ids.secao), 'grade')).toMatchObject({ texto: 'Da seção.', origem: 'propria', deQuem: { id: api.ids.secao } });
    // a corporação continua com o seu
    expect(daChave(await ler('admin', api.ids.raiz), 'grade')).toMatchObject({ texto: 'De cima.', origem: 'propria' });
  });

  it('quem só consulta a unidade (conta sem nível de acesso nela) lê a ajuda', async () => {
    await gravar('admin', api.ids.raiz, 'cotas', 'Cotas para todos.');
    expect(daChave(await ler('semPapel', api.ids.secao), 'cotas').texto).toBe('Cotas para todos.');
  });

  it('a unidade que não existe é 404', async () => {
    expect((await api.pedir('escalante', 'GET', ajuda('00000000-0000-4000-8000-000000000999'))).status).toBe(404);
    expect((await api.pedir('escalante', 'GET', ajuda('nao-e-id'))).status).toBe(404);
  });
});

describe('mudar o texto (PUT e DELETE)', () => {
  it('o gestor muda o texto da unidade; o escalante recebe 403 e nada é gravado', async () => {
    const negado = await gravar('escalante', api.ids.secao, 'grade', 'Não pode.');
    expect(negado.status).toBe(403);
    expect(await linhas()).toBe(0);
    const r = await gravar('gestorGb', api.ids.secao, 'grade', '  Pode.  ');
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ chave: 'grade', texto: 'Pode.', origem: 'propria' });
    expect(await linhas()).toBe(1);
    // gravar de novo troca o texto (uma linha por unidade e chave)
    await gravar('gestorGb', api.ids.secao, 'grade', 'Outro texto.');
    expect(await linhas()).toBe(1);
    expect(daChave(await ler('escalante', api.ids.secao), 'grade').texto).toBe('Outro texto.');
    // quem mudou e quando ficam na linha
    const linha = (await api.banco.query<{ atualizado_por: string }>('select atualizado_por from ajuda_texto')).rows[0]!;
    expect(linha.atualizado_por).toBe(api.usuarios.gestorGb);
  });

  it('o gestor de outra unidade recebe 403 e nada é gravado: o do 2º GB não muda a corporação', async () => {
    const r = await gravar('gestorGb', api.ids.raiz, 'grade', 'Invasão.');
    expect(r.status).toBe(403);
    expect(await linhas()).toBe(0);
    expect((await api.pedir('gestorGb', 'DELETE', `${ajuda(api.ids.raiz)}/grade`)).status).toBe(403);
    // o administrador, na raiz, muda o texto da corporação
    expect((await gravar('admin', api.ids.raiz, 'grade', 'Da corporação.')).status).toBe(200);
  });

  it('chave desconhecida e texto vazio dão 400; texto acima de 4000 caracteres dá 400, e 4000 passa', async () => {
    const chave = await gravar('gestorGb', api.ids.secao, 'inexistente', 'Texto.');
    expect(chave.status).toBe(400);
    expect(await linhas()).toBe(0);
    expect((await gravar('gestorGb', api.ids.secao, 'grade', '')).status).toBe(400);
    expect((await gravar('gestorGb', api.ids.secao, 'grade', '   ')).status).toBe(400);
    expect((await api.pedir('gestorGb', 'PUT', `${ajuda(api.ids.secao)}/grade`, {})).status).toBe(400);
    expect((await gravar('gestorGb', api.ids.secao, 'grade', 'a'.repeat(4001))).status).toBe(400);
    expect(await linhas()).toBe(0);
    expect((await gravar('gestorGb', api.ids.secao, 'grade', 'a'.repeat(4000))).status).toBe(200);
    expect((await api.pedir('gestorGb', 'DELETE', `${ajuda(api.ids.secao)}/inexistente`)).status).toBe(400);
  });

  it('a permissão vem antes da validação: o escalante com chave inválida recebe 403, e a unidade que não existe nunca grava', async () => {
    expect((await gravar('escalante', api.ids.secao, 'inexistente', 'Texto.')).status).toBe(403);
    expect((await gravar('escalante', api.ids.secao, 'grade', '')).status).toBe(403);
    const sem = '00000000-0000-4000-8000-000000000999';
    expect([403, 404]).toContain((await gravar('admin', sem, 'grade', 'Texto.')).status);
    expect([403, 404]).toContain((await api.pedir('admin', 'DELETE', `${ajuda(sem)}/grade`)).status);
    expect(await linhas()).toBe(0);
  });

  it('DELETE volta ao texto de cima; sem linha própria responde 204 sem erro', async () => {
    await gravar('admin', api.ids.raiz, 'grade', 'De cima.');
    await gravar('gestorGb', api.ids.secao, 'grade', 'Da seção.');
    expect((await api.pedir('escalante', 'DELETE', `${ajuda(api.ids.secao)}/grade`)).status).toBe(403);
    expect(await linhas()).toBe(2);
    const r = await api.pedir('gestorGb', 'DELETE', `${ajuda(api.ids.secao)}/grade`);
    expect(r.status).toBe(204);
    expect(daChave(await ler('escalante', api.ids.secao), 'grade')).toMatchObject({ texto: 'De cima.', origem: 'herdada' });
    expect((await api.pedir('gestorGb', 'DELETE', `${ajuda(api.ids.secao)}/grade`)).status).toBe(204);
    // sem nada acima, volta ao inicial
    await api.pedir('admin', 'DELETE', `${ajuda(api.ids.raiz)}/grade`);
    expect(daChave(await ler('escalante', api.ids.secao), 'grade')).toMatchObject({ texto: TEXTOS_INICIAIS.grade, origem: 'inicial' });
  });

  it('a gravação entra na auditoria, com a unidade', async () => {
    await gravar('gestorGb', api.ids.secao, 'turnos', 'Texto de turnos.');
    const { rows } = await api.banco.query<{ unidade_id: string; acao: string }>("select unidade_id, acao from auditoria where tabela = 'ajuda_texto' order by id desc limit 1");
    expect(rows[0]).toMatchObject({ unidade_id: api.ids.secao, acao: 'insert' });
  });
});
