import type { BaralhoDeBaixo, BaralhoDoQuiz, CartaoDoQuiz, TemaDoQuiz, TemaDoQuizComBaralhos } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import type { ApiDeTeste, Quem } from './apoio-api.ts';
import { apiComQuiz } from './apoio-quiz.ts';

// 6.118, Task 2: o acervo de temas, baralhos e cartões, e a cópia dos de baixo. Dados fictícios (D7).
let api: ApiDeTeste;
let ala: string;
let irma: string;
const erro = async (r: Response) => ((await r.json()) as { erro: string; campos?: Record<string, string> });
const criar = async (quem: Quem, caminho: string, corpo: unknown) => {
  const r = await api.pedir(quem, 'POST', caminho, corpo);
  expect(r.status, `${caminho} ${await r.clone().text()}`).toBe(201);
  return ((await r.json()) as { id: string }).id;
};
const tema = (nome: string, unidadeId: string, quem: Quem = 'admin') => criar(quem, '/api/quiz/temas', { nome, unidadeId });
const baralho = (temaId: string, nome: string, quem: Quem = 'admin') => criar(quem, '/api/quiz/baralhos', { temaId, nome });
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
  it('o auxiliar da seção cria tema, baralho e cartões (múltipla escolha e verdadeiro ou falso), e a lista conta', async () => {
    const t = await tema('Salvamento aquático', api.ids.secao, 'escalante');
    const b = await baralho(t, 'Abordagem da vítima', 'escalante');
    await cartao(b, MULTIPLA, 'escalante');
    await cartao(b, VF, 'escalante');
    const lido = await doBaralho(b, 'escalante');
    expect(lido.cartoes.map((c) => [c.ordem, c.tipo, c.certa, c.tempoSegundos])).toEqual([[1, 'multipla', 'B', 20], [2, 'vf', 'B', 15]]);
    expect(lido.baralho).toMatchObject({ nome: 'Abordagem da vítima', cartoes: 2, unidadeSigla: '1ª SB', copia: null, usadoEm: null });
    const temas = (await (await api.pedir('escalante', 'GET', `/api/quiz/temas?unidade=${api.ids.secao}`)).json()) as TemaDoQuiz[];
    expect(temas).toContainEqual({ id: t, nome: 'Salvamento aquático', temaPaiId: null, baralhos: 1 });
    const comBaralhos = (await (await api.pedir('escalante', 'GET', `/api/quiz/temas/${t}`)).json()) as TemaDoQuizComBaralhos;
    expect(comBaralhos).toMatchObject({ nome: 'Salvamento aquático', podeMexer: true, baralhos: [{ id: b, cartoes: 2 }] });
  });

  it('quem não cuida da Instrução da unidade recebe 403, ao criar e ao ver as respostas', async () => {
    const t = await tema('Incêndio', api.ids.secao);
    const b = await baralho(t, 'Mangueiras');
    expect((await api.pedir('semPapel', 'POST', '/api/quiz/temas', { nome: 'x', unidadeId: api.ids.secao })).status).toBe(403);
    expect((await api.pedir('semPapel', 'POST', '/api/quiz/baralhos', { temaId: t, nome: 'x' })).status).toBe(403);
    expect((await api.pedir('semPapel', 'POST', `/api/quiz/baralhos/${b}/cartoes`, MULTIPLA)).status).toBe(403);
    expect((await api.pedir('semPapel', 'GET', `/api/quiz/baralhos/${b}`)).status).toBe(403);
    // copiar leva as respostas junto: pede a Instrução da unidade de destino (a varredura de isolamento não cobre esta rota, que valida o corpo antes)
    expect((await api.pedir('semPapel', 'POST', `/api/quiz/baralhos/${b}/copiar`, { temaId: t })).status).toBe(403);
    expect((await api.pedir('semPapel', 'GET', `/api/quiz/temas?unidade=${api.ids.secao}`)).status).toBe(403);
  });

  it('o cartão conferido: a certa precisa ser uma alternativa preenchida, e a C vem antes da D', async () => {
    const b = await baralho(await tema('Altura', api.ids.secao), 'Nós');
    const semD = await api.pedir('admin', 'POST', `/api/quiz/baralhos/${b}/cartoes`, { ...MULTIPLA, c: null, d: null, certa: 'D' });
    expect([semD.status, (await erro(semD)).campos?.certa]).toEqual([400, 'A certa precisa ser uma alternativa preenchida.']);
    const semC = await api.pedir('admin', 'POST', `/api/quiz/baralhos/${b}/cartoes`, { ...MULTIPLA, c: null });
    expect([semC.status, (await erro(semC)).campos?.c]).toEqual([400, 'Preencha a C antes da D.']);
    expect((await doBaralho(b)).cartoes).toEqual([]);
  });

  it('o tema com baralho não se apaga; sem nada, apaga', async () => {
    const cheio = await tema('Cheio', api.ids.secao);
    await baralho(cheio, 'Um');
    const r = await api.pedir('admin', 'DELETE', `/api/quiz/temas/${cheio}`);
    expect([r.status, (await erro(r)).erro]).toEqual([409, 'O tema tem baralhos ou subtemas.']);
    const vazio = await tema('Vazio', api.ids.secao);
    expect((await api.pedir('admin', 'DELETE', `/api/quiz/temas/${vazio}`)).status).toBe(204);
  });
});

// Review Focus 4
describe('pegar um baralho de baixo', () => {
  it('a 1ª SB vê o da seção de baixo e não o da irmã; copiar cria o dela com a origem, e mudar a cópia não muda o original', async () => {
    const tDaAla = await tema('Equipamentos', ala);
    const original = await baralho(tDaAla, 'Equipamentos');
    await cartao(original);
    await cartao(original, VF);
    await baralho(await tema('Da irmã', irma), 'Nós e amarrações');
    const destino = await tema('Equipamentos', api.ids.secao, 'escalante');
    const lista = (await (await api.pedir('escalante', 'GET', `/api/quiz/baralhos-de-baixo?temaId=${destino}`)).json()) as BaralhoDeBaixo[];
    expect(lista).toEqual([{ id: original, nome: 'Equipamentos', cartoes: 2, unidadeSigla: 'ALA Q', tema: 'Equipamentos', mesmoTema: true, jaCopiado: false }]);
    const copia = await criar('escalante', `/api/quiz/baralhos/${original}/copiar`, { temaId: destino });
    const c = await doBaralho(copia, 'escalante');
    expect(c.baralho).toMatchObject({ nome: 'Equipamentos', unidadeSigla: '1ª SB', cartoes: 2, copia: { de: 'ALA Q', em: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) } });
    expect((await api.pedir('escalante', 'PATCH', `/api/quiz/cartoes/${c.cartoes[0]!.id}`, { ...MULTIPLA, pergunta: 'Mudada na cópia' })).status).toBe(200);
    expect((await doBaralho(original)).cartoes[0]!.pergunta).toBe(MULTIPLA.pergunta);
    const depois = (await (await api.pedir('escalante', 'GET', `/api/quiz/baralhos-de-baixo?temaId=${destino}`)).json()) as BaralhoDeBaixo[];
    expect(depois[0]!.jaCopiado).toBe(true);
  });

  it('quem não está acima da unidade do original não o vê nem o copia', async () => {
    const original = await baralho(await tema('Só da ala', ala), 'Reservado');
    await cartao(original);
    const naIrma = await tema('Destino na irmã', irma);
    expect(((await (await api.pedir('admin', 'GET', `/api/quiz/baralhos-de-baixo?temaId=${naIrma}`)).json()) as BaralhoDeBaixo[]).map((b) => b.id)).not.toContain(original);
    const r = await api.pedir('admin', 'POST', `/api/quiz/baralhos/${original}/copiar`, { temaId: naIrma });
    expect([r.status, (await erro(r)).erro]).toEqual([403, 'Só dá para pegar baralhos das unidades de baixo.']);
    // o escalante da 1ª SB não abre as respostas de um baralho de outra unidade
    expect((await api.pedir('escalante', 'GET', `/api/quiz/baralhos/${await baralho(await tema('Irmã 2', irma), 'Dela')}`)).status).toBe(403);
  });
});
