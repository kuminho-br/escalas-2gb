import type { BaralhoDeBaixo, BaralhoDoQuiz, CartaoDoQuiz, GrupoDeBaralhos } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import type { ApiDeTeste, Quem } from './apoio-api.ts';
import { apiComQuiz } from './apoio-quiz.ts';

// 6.118, Task 2 (e 6.245.1: os baralhos ficam nas pastas do acervo): o acervo de baralhos e cartões, e a cópia dos de baixo. Dados fictícios (D7).
let api: ApiDeTeste;
let ala: string;
let irma: string;
const erro = async (r: Response) => ((await r.json()) as { erro: string; campos?: Record<string, string> });
const criar = async (quem: Quem, caminho: string, corpo: unknown) => {
  const r = await api.pedir(quem, 'POST', caminho, corpo);
  expect(r.status, `${caminho} ${await r.clone().text()}`).toBe(201);
  return ((await r.json()) as { id: string }).id;
};
const pasta = (nome: string, unidadeId: string, quem: Quem = 'admin') => criar(quem, `/api/unidades/${unidadeId}/acervo/pastas`, { nome, pastaPaiId: null });
const baralho = (pastaId: string, nome: string, unidadeId: string, quem: Quem = 'admin') => criar(quem, '/api/quiz/baralhos', { pastaId, nome, unidadeId });
const MULTIPLA = { pergunta: 'Ao avistar uma vítima de afogamento, qual é o primeiro passo?', a: 'Entrar na água na hora', b: 'Avaliar a cena e acionar o socorro', c: 'Tirar o fardamento', d: 'Gritar para a vítima nadar', certa: 'B', tempoSegundos: 20 };
const VF = { pergunta: 'A vítima em pânico deve ser abordada de frente.', a: 'Verdadeiro', b: 'Falso', c: null, d: null, certa: 'B', tempoSegundos: 15 };
const cartao = (baralhoId: string, dados: unknown = MULTIPLA, quem: Quem = 'admin') => criar(quem, `/api/quiz/baralhos/${baralhoId}/cartoes`, dados);
const doBaralho = async (id: string, quem: Quem = 'admin') => (await (await api.pedir(quem, 'GET', `/api/quiz/baralhos/${id}`)).json()) as { baralho: BaralhoDoQuiz; cartoes: CartaoDoQuiz[] };

beforeAll(async () => {
  api = await apiComQuiz();
  ala = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'ALA Q', nome: 'Ala do quiz', mae_id: api.ids.secao, desde: '2020-01-01' });
  irma = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
});
afterAll(async () => {
  await api.fechar();
});

describe('o acervo', () => {
  it('o auxiliar da seção cria pasta, baralho e cartões (múltipla escolha e verdadeiro ou falso), e a lista de quem conduz traz o baralho na pasta', async () => {
    const t = await pasta('Salvamento aquático', api.ids.secao, 'escalante');
    const b = await baralho(t, 'Abordagem da vítima', api.ids.secao, 'escalante');
    await cartao(b, MULTIPLA, 'escalante');
    await cartao(b, VF, 'escalante');
    const lido = await doBaralho(b, 'escalante');
    expect(lido.cartoes.map((c) => [c.ordem, c.tipo, c.certa, c.tempoSegundos])).toEqual([[1, 'multipla', 'B', 20], [2, 'vf', 'B', 15]]);
    expect(lido.baralho).toMatchObject({ nome: 'Abordagem da vítima', cartoes: 2, unidadeSigla: '1ª SB', copia: null, usadoEm: null });
    const grupos = (await (await api.pedir('escalante', 'GET', `/api/quiz/baralhos?unidade=${api.ids.secao}`)).json()) as GrupoDeBaralhos[];
    expect(grupos.find((g) => g.pastaId === t)).toMatchObject({ pasta: 'Salvamento aquático', podeMexer: true, baralhos: [{ id: b, cartoes: 2, pastaId: t }] });
  });

  it('quem não cuida da Instrução da unidade recebe 403, ao criar e ao ver as respostas', async () => {
    const t = await pasta('Incêndio', api.ids.secao);
    const b = await baralho(t, 'Mangueiras', api.ids.secao);
    expect((await api.pedir('semPapel', 'POST', `/api/unidades/${api.ids.secao}/acervo/pastas`, { nome: 'x', pastaPaiId: null })).status).toBe(403);
    expect((await api.pedir('semPapel', 'POST', '/api/quiz/baralhos', { pastaId: t, nome: 'x', unidadeId: api.ids.secao })).status).toBe(403);
    expect((await api.pedir('semPapel', 'POST', `/api/quiz/baralhos/${b}/cartoes`, MULTIPLA)).status).toBe(403);
    expect((await api.pedir('semPapel', 'GET', `/api/quiz/baralhos/${b}`)).status).toBe(403);
    // copiar leva as respostas junto: pede a Instrução da unidade de destino (a varredura de isolamento não cobre esta rota, que valida o corpo antes)
    expect((await api.pedir('semPapel', 'POST', `/api/quiz/baralhos/${b}/copiar`, { pastaId: t, unidadeId: api.ids.secao })).status).toBe(403);
    expect((await api.pedir('semPapel', 'GET', `/api/quiz/baralhos?unidade=${api.ids.secao}`)).status).toBe(403);
  });

  it('quem conduz escolhe só entre os baralhos da própria unidade: o de cima não aparece (a sala nasce na unidade do baralho)', async () => {
    const doGb = await baralho(await pasta('Do 2º GB', api.ids.gb), 'Baralho do GB', api.ids.gb);
    const proprio = await baralho(await pasta('Da 1ª SB', api.ids.secao, 'escalante'), 'Baralho da SB', api.ids.secao, 'escalante');
    const grupos = (await (await api.pedir('escalante', 'GET', `/api/quiz/baralhos?unidade=${api.ids.secao}`)).json()) as GrupoDeBaralhos[];
    const ids = grupos.flatMap((g) => g.baralhos.map((b) => b.id));
    expect(ids).toContain(proprio);
    expect(ids).not.toContain(doGb);
  });

  it('o cartão conferido: a certa precisa ser uma alternativa preenchida, e a C vem antes da D', async () => {
    const b = await baralho(await pasta('Altura', api.ids.secao), 'Nós', api.ids.secao);
    const semD = await api.pedir('admin', 'POST', `/api/quiz/baralhos/${b}/cartoes`, { ...MULTIPLA, c: null, d: null, certa: 'D' });
    expect([semD.status, (await erro(semD)).campos?.certa]).toEqual([400, 'A certa precisa ser uma alternativa preenchida.']);
    const semC = await api.pedir('admin', 'POST', `/api/quiz/baralhos/${b}/cartoes`, { ...MULTIPLA, c: null });
    expect([semC.status, (await erro(semC)).campos?.c]).toEqual([400, 'Preencha a C antes da D.']);
    expect((await doBaralho(b)).cartoes).toEqual([]);
  });

  it('a pasta com baralho não se apaga; sem nada, apaga', async () => {
    const cheia = await pasta('Cheia', api.ids.secao);
    await baralho(cheia, 'Um', api.ids.secao);
    const r = await api.pedir('admin', 'DELETE', `/api/acervo/pastas/${cheia}`);
    expect([r.status, (await erro(r)).erro]).toEqual([409, 'A pasta tem subpastas, materiais ou baralhos.']);
    const vazia = await pasta('Vazia', api.ids.secao);
    expect((await api.pedir('admin', 'DELETE', `/api/acervo/pastas/${vazia}`)).status).toBe(204);
  });
});

// Review Focus 4
describe('pegar um baralho de baixo', () => {
  it('a 1ª SB vê o da seção de baixo e não o da irmã; copiar cria o dela com a origem, e mudar a cópia não muda o original', async () => {
    const pDaAla = await pasta('Equipamentos', ala);
    const original = await baralho(pDaAla, 'Equipamentos', ala);
    await cartao(original);
    await cartao(original, VF);
    await baralho(await pasta('Da irmã', irma), 'Nós e amarrações', irma);
    const destino = await pasta('Equipamentos', api.ids.secao, 'escalante');
    const lista = (await (await api.pedir('escalante', 'GET', `/api/quiz/baralhos-de-baixo?pastaId=${destino}&unidade=${api.ids.secao}`)).json()) as BaralhoDeBaixo[];
    expect(lista).toEqual([{ id: original, nome: 'Equipamentos', cartoes: 2, unidadeSigla: 'ALA Q', pasta: 'Equipamentos', mesmaPasta: true, jaCopiado: false }]);
    const copia = await criar('escalante', `/api/quiz/baralhos/${original}/copiar`, { pastaId: destino, unidadeId: api.ids.secao });
    const c = await doBaralho(copia, 'escalante');
    expect(c.baralho).toMatchObject({ nome: 'Equipamentos', unidadeSigla: '1ª SB', cartoes: 2, copia: { de: 'ALA Q', em: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) } });
    expect((await api.pedir('escalante', 'PATCH', `/api/quiz/cartoes/${c.cartoes[0]!.id}`, { ...MULTIPLA, pergunta: 'Mudada na cópia' })).status).toBe(200);
    expect((await doBaralho(original)).cartoes[0]!.pergunta).toBe(MULTIPLA.pergunta);
    const depois = (await (await api.pedir('escalante', 'GET', `/api/quiz/baralhos-de-baixo?pastaId=${destino}&unidade=${api.ids.secao}`)).json()) as BaralhoDeBaixo[];
    expect(depois[0]!.jaCopiado).toBe(true);
  });

  it('quem não está acima da unidade do original não o vê nem o copia', async () => {
    const original = await baralho(await pasta('Só da ala', ala), 'Reservado', ala);
    await cartao(original);
    const naIrma = await pasta('Destino na irmã', irma);
    expect(((await (await api.pedir('admin', 'GET', `/api/quiz/baralhos-de-baixo?pastaId=${naIrma}&unidade=${irma}`)).json()) as BaralhoDeBaixo[]).map((b) => b.id)).not.toContain(original);
    const r = await api.pedir('admin', 'POST', `/api/quiz/baralhos/${original}/copiar`, { pastaId: naIrma, unidadeId: irma });
    expect([r.status, (await erro(r)).erro]).toEqual([403, 'Só dá para pegar baralhos das unidades de baixo.']);
    // o escalante da 1ª SB não abre as respostas de um baralho de outra unidade
    expect((await api.pedir('escalante', 'GET', `/api/quiz/baralhos/${await baralho(await pasta('Irmã 2', irma), 'Dela', irma)}`)).status).toBe(403);
  });
});
