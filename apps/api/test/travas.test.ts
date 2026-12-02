import type { TravaDoAssunto } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { travaDoTema } from '../src/travas/travas.ts';
import { inserir } from './banco-teste.ts';
import { divisoesDoGb, entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.98.2, Tarefa 2: quem trava, a trava que alcança uma unidade e as rotas das travas. Cenário fictício (D7): o CBMPE, o 2º GB, a 1ª SB (abaixo do 2º GB) e a SICT (abaixo da DA, do 2º GB),
// cujo gestor tem a competência de Instrução sobre o 2º GB (o assessor).
let api: ApiDeTeste;
let sict: string;
const p = {} as Record<'gestorSb1' | 'gestorSict' | 'escSict', Pessoa>;
const hoje = hojeRecife();
const travar = (quem: Pessoa | 'admin' | 'escalante' | 'gestorGb', unidade: string, assunto: string) => pedir(quem, 'POST', `/api/unidades/${unidade}/travas`, { assunto });
const tirar = (quem: Pessoa | 'admin' | 'escalante' | 'gestorGb', unidade: string, assunto: string) => pedir(quem, 'DELETE', `/api/unidades/${unidade}/travas/${assunto}`);
const pedir = (quem: Pessoa | 'admin' | 'escalante' | 'gestorGb', metodo: string, caminho: string, corpo?: unknown) => (typeof quem === 'string' ? api.pedir(quem, metodo, caminho, corpo) : quem.pedir(metodo, caminho, corpo));
const lista = async (quem: Pessoa | 'admin' | 'escalante' | 'gestorGb', unidade: string): Promise<TravaDoAssunto[]> => (await pedir(quem, 'GET', `/api/unidades/${unidade}/travas`)).json();
const doAssunto = (l: TravaDoAssunto[], a: string) => l.find((t) => t.assunto === a)!;

beforeAll(async () => {
  api = await montarApi();
  const { da } = await divisoesDoGb(api);
  sict = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SICT', nome: 'Seção de Instrução de teste', mae_id: da, desde: '2020-01-01' });
  p.gestorSb1 = await entrarComo(api, { matricula: '100801-1', nome: 'GESTORSB1', nivel: { papel: 'gestor', unidadeId: api.ids.secao } });
  p.gestorSict = await entrarComo(api, { matricula: '100802-2', nome: 'GESTORSICT', nivel: { papel: 'gestor', unidadeId: sict } });
  p.escSict = await entrarComo(api, { matricula: '100803-3', nome: 'ESCSICT', nivel: { papel: 'escalante', unidadeId: sict } });
  // a SICT cuida da Instrução do 2º GB e de tudo abaixo dele
  await inserir(api.banco, 'competencia', { unidade_id: sict, assunto: 'instrucao', alcance_unidade_id: api.ids.gb, inclui_abaixo: true, desde: '2026-01-01' });
});
afterAll(async () => {
  await api.fechar();
});

describe('a trava que alcança uma unidade', () => {
  it('o gestor do 2º GB trava Serviços e a 1ª SB vê Travado por 2º GB', async () => {
    const r = await travar('gestorGb', api.ids.gb, 'servicos');
    expect(r.status).toBe(201);
    expect(await travaDoTema(api.banco, api.ids.secao, 'servicos', hoje)).toEqual({ unidadeId: api.ids.gb, rotulo: '2º GB' });
    const vista = doAssunto(await lista('escalante', api.ids.secao), 'servicos');
    expect(vista).toMatchObject({ travadoPor: { unidadeId: api.ids.gb, rotulo: '2º GB' }, travaPropria: false, podeTravar: false });
    // outros assuntos seguem livres
    expect(doAssunto(await lista('escalante', api.ids.secao), 'equipes').travadoPor).toBeNull();
  });

  it('a unidade que travou não fica travada: o 2º GB segue editando o que travou (Review Focus 1)', async () => {
    expect(await travaDoTema(api.banco, api.ids.gb, 'servicos', hoje)).toBeNull();
    expect(doAssunto(await lista('gestorGb', api.ids.gb), 'servicos')).toMatchObject({ travadoPor: null, travaPropria: true, podeTravar: true });
  });

  it('a trava mais alta vence; tirada a de cima, vale a de baixo (Review Focus 3)', async () => {
    expect((await travar('admin', api.ids.raiz, 'servicos')).status).toBe(201);
    expect(await travaDoTema(api.banco, api.ids.secao, 'servicos', hoje)).toEqual({ unidadeId: api.ids.raiz, rotulo: 'CBMPE' });
    expect((await tirar('admin', api.ids.raiz, 'servicos')).status).toBe(200);
    expect(await travaDoTema(api.banco, api.ids.secao, 'servicos', hoje)).toEqual({ unidadeId: api.ids.gb, rotulo: '2º GB' });
  });

  it('a trava repetida na mesma unidade é 409; o assunto fora do catálogo é 400', async () => {
    const r = await travar('gestorGb', api.ids.gb, 'servicos');
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Este assunto já está travado nesta unidade.');
    expect((await travar('gestorGb', api.ids.gb, 'cozinha')).status).toBe(400);
  });
});

describe('quem trava e quem tira', () => {
  it('o gestor da SICT, com a competência de Instrução sobre o 2º GB, trava o Cronograma no 2º GB: a dona é o 2º GB e quem marcou é ele (Review Focus 2)', async () => {
    const r = await travar(p.gestorSict, api.ids.gb, 'cronograma');
    expect(r.status).toBe(201);
    const { rows } = await api.banco.query<{ unidade_id: string; marcada_por: string }>("select unidade_id, marcada_por from trava where assunto = 'cronograma' and retirada_em is null");
    expect(rows).toEqual([{ unidade_id: api.ids.gb, marcada_por: p.gestorSict.usuarioId }]);
  });

  it('o auxiliar não trava, nem o da SICT, nem o da 1ª SB', async () => {
    for (const quem of [p.escSict, 'escalante' as const]) {
      const r = await travar(quem, quem === 'escalante' ? api.ids.secao : api.ids.gb, 'regras');
      expect(r.status).toBe(403);
      expect((await r.json()).erro).toBe('Só o gestor trava a configuração.');
    }
  });

  it('o gestor da 1ª SB não tira a trava do 2º GB (a unidade de baixo não tem poder sobre a de cima)', async () => {
    expect((await tirar(p.gestorSb1, api.ids.gb, 'servicos')).status).toBe(403);
    expect(await travaDoTema(api.banco, api.ids.secao, 'servicos', hoje)).not.toBeNull();
  });

  it('o gestor da SICT não trava Serviços no 2º GB: a competência dele é de Instrução, e não de Escalas', async () => {
    expect((await travar(p.gestorSict, api.ids.gb, 'equipes')).status).toBe(403);
  });

  it('ajuda e endereço só a hierarquia trava: a competência não vale', async () => {
    await api.banco.query("insert into competencia (unidade_id, assunto, alcance_unidade_id, inclui_abaixo, desde) values ($1, 'escalas', $2, true, '2026-01-01')", [sict, api.ids.gb]);
    expect((await travar(p.gestorSict, api.ids.gb, 'ajuda')).status).toBe(403);
    expect((await travar(p.gestorSict, api.ids.gb, 'endereco')).status).toBe(403);
    // com a de Escalas, o gestor da SICT já trava Equipes
    expect((await travar(p.gestorSict, api.ids.gb, 'equipes')).status).toBe(201);
    // a hierarquia trava
    expect((await travar('gestorGb', api.ids.gb, 'ajuda')).status).toBe(201);
  });

  it('o gestor da unidade tira a que marcou: a trava fica guardada com quem retirou e quando', async () => {
    expect((await tirar('gestorGb', api.ids.gb, 'ajuda')).status).toBe(200);
    const { rows } = await api.banco.query<{ retirada_por: string; retirada_em: string }>("select retirada_por, retirada_em from trava where assunto = 'ajuda' and unidade_id = $1", [api.ids.gb]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.retirada_por).toBe(api.usuarios.gestorGb);
    expect(rows[0]!.retirada_em).not.toBeNull();
    // sem trava ativa, tirar é 404
    expect((await tirar('gestorGb', api.ids.gb, 'ajuda')).status).toBe(404);
  });

  it('a lista é de quem tem qualquer papel na unidade: o militar comum é 403', async () => {
    expect((await api.pedir('semPapel', 'GET', `/api/unidades/${api.ids.secao}/travas`)).status).toBe(403);
    expect(await lista('escalante', api.ids.secao)).toHaveLength(12);
  });

  it('o administrador nunca é travado: a lista dele não traz "travado por", mesmo com a trava de cima', async () => {
    expect((await travar('gestorGb', api.ids.gb, 'feriados')).status).toBe(201);
    expect(doAssunto(await lista('escalante', api.ids.secao), 'feriados').travadoPor).not.toBeNull();
    expect(doAssunto(await lista('admin', api.ids.secao), 'feriados')).toMatchObject({ travadoPor: null, podeTravar: true });
  });
});
