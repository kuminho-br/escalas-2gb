import type { DeficienciasDoQuiz, MilitarDoQuiz } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { entrarComo, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { apiComQuiz } from './apoio-quiz.ts';
import { inserir } from './banco-teste.ts';

// 6.118, Task 5: as deficiências de cada militar, sobre respostas fictícias (D7). ALFA e BRAVO lotados na 1ª SB; CHARLIE, no 2º GB (acima do escalante da seção).
const MSG = 'Você só vê as suas deficiências.';
let api: ApiDeTeste;
const gente: Record<'ALFA' | 'BRAVO' | 'CHARLIE', Pessoa> = {} as never;
const diasAtras = (n: number) => new Date(Date.now() - n * 86_400_000);
const erro = async (r: Response) => [r.status, ((await r.json()) as { erro: string }).erro];

beforeAll(async () => {
  api = await apiComQuiz();
  const sb = api.ids.secao;
  for (const [i, nome] of (['ALFA', 'BRAVO', 'CHARLIE'] as const).entries()) {
    gente[nome] = await entrarComo(api, { matricula: `10118${i}-${i}`, nome });
    await inserir(api.banco, 'rastreio', { militar_id: gente[nome].militarId, unidade_id: nome === 'CHARLIE' ? api.ids.gb : sb, jornada: 'adm', desde: `${hojeRecife().slice(0, 7)}-01` });
  }
  const cartoes: Record<string, { baralho: string; id: string }> = {};
  for (const [tema, sigla] of [['Salvamento', 'SALV'], ['APH', 'APH']] as const) {
    const t = await inserir(api.banco, 'acervo_pasta', { unidade_id: sb, nome: tema });
    const b = await inserir(api.banco, 'quiz_baralho', { pasta_id: t, unidade_id: sb, nome: `Baralho ${sigla}` });
    for (let n = 1; n <= 4; n++) cartoes[`${sigla} ${n}`] = { baralho: b, id: await inserir(api.banco, 'quiz_cartao', { baralho_id: b, pergunta: `${sigla} ${n}`, tipo: 'multipla', a: 'x', b: 'y', certa: 'A', tempo_segundos: 20, ordem: n }) };
  }
  /** Uma sessão encerrada (ou com a pergunta `noAr`) e as respostas de ALFA nela: true acertou, false errou, null deixou o tempo acabar. */
  const sessao = async (dias: number, respostas: [string, boolean | null][], noAr?: string) => {
    const porBaralho = new Map<string, [string, boolean | null][]>();
    for (const r of respostas) porBaralho.set(cartoes[r[0]]!.baralho, [...(porBaralho.get(cartoes[r[0]]!.baralho) ?? []), r]);
    for (const [baralho, dele] of porBaralho) {
      const s = await inserir(api.banco, 'quiz_sessao', {
        baralho_id: baralho, unidade_id: sb, data: diasAtras(dias).toISOString().slice(0, 10), horario: '14:00',
        estado: noAr ? 'pergunta_no_ar' : 'encerrada', cartao_atual_id: noAr ? cartoes[noAr]!.id : null, liberada_em: noAr ? new Date() : null, encerrada_em: noAr ? null : new Date(),
      });
      for (const [pergunta, acertou] of dele) {
        await inserir(api.banco, 'quiz_resposta', { sessao_id: s, cartao_id: cartoes[pergunta]!.id, militar_id: gente.ALFA.militarId, alternativa: acertou === null ? null : acertou ? 'A' : 'B', acertou: acertou === true, milissegundos: acertou === null ? null : 3000, em: diasAtras(dias) });
      }
    }
  };
  await sessao(10, [['SALV 1', true], ['SALV 2', false], ['SALV 3', true], ['SALV 4', false], ['APH 1', false], ['APH 2', false], ['APH 3', true], ['APH 4', false]]);
  await sessao(5, [['SALV 1', true], ['SALV 2', true], ['SALV 3', null], ['SALV 4', true], ['APH 1', false], ['APH 2', true]]);
  await sessao(120, [['APH 3', false]]);
  await sessao(0, [['APH 3', false]], 'APH 3');
});
afterAll(async () => {
  await api.fechar();
});

describe('o cálculo', () => {
  it('o acerto por tema (o mais fraco primeiro) e as cinco que mais erra, nos últimos 3 meses, sem a pergunta no ar', async () => {
    const r = await gente.ALFA.pedir('GET', '/api/quiz/deficiencias');
    expect(r.status, await r.clone().text()).toBe(200);
    expect(await r.json()).toEqual({
      militar: { id: gente.ALFA.militarId, nome: 'SD ALFA' },
      meses: 3,
      porTema: [{ tema: 'APH', acerto: 33, respostas: 6 }, { tema: 'Salvamento', acerto: 63, respostas: 8 }],
      maisErra: [
        { pergunta: 'APH 1', tema: 'APH', errou: 2, de: 2 },
        { pergunta: 'APH 4', tema: 'APH', errou: 1, de: 1 },
        { pergunta: 'APH 2', tema: 'APH', errou: 1, de: 2 },
        { pergunta: 'SALV 2', tema: 'Salvamento', errou: 1, de: 2 },
        { pergunta: 'SALV 3', tema: 'Salvamento', errou: 1, de: 2 },
      ],
    } satisfies DeficienciasDoQuiz);
  });

  it('com mais meses, entra o que é mais antigo', async () => {
    const d = (await (await gente.ALFA.pedir('GET', '/api/quiz/deficiencias?meses=6')).json()) as DeficienciasDoQuiz;
    expect(d.porTema.find((t) => t.tema === 'APH')).toEqual({ tema: 'APH', acerto: 29, respostas: 7 });
  });

  it('quem nunca respondeu tem as listas vazias', async () => {
    expect(await (await gente.BRAVO.pedir('GET', '/api/quiz/deficiencias')).json()).toMatchObject({ porTema: [], maisErra: [] });
  });
});

describe('quem vê', () => {
  it('o militar só as dele; quem cuida da Instrução e o gestor veem as da unidade', async () => {
    expect((await gente.ALFA.pedir('GET', `/api/quiz/deficiencias?militarId=${gente.ALFA.militarId}`)).status).toBe(200);
    expect(await erro(await gente.BRAVO.pedir('GET', `/api/quiz/deficiencias?militarId=${gente.ALFA.militarId}`))).toEqual([403, MSG]);
    expect((await api.pedir('escalante', 'GET', `/api/quiz/deficiencias?militarId=${gente.ALFA.militarId}`)).status).toBe(200);
    expect((await api.pedir('gestorGb', 'GET', `/api/quiz/deficiencias?militarId=${gente.ALFA.militarId}`)).status).toBe(200);
    expect(await erro(await api.pedir('escalante', 'GET', `/api/quiz/deficiencias?militarId=${gente.CHARLIE.militarId}`))).toEqual([403, MSG]);
    expect((await api.pedir('escalante', 'GET', '/api/quiz/deficiencias?militarId=nao-e-id')).status).toBe(404);
  });

  it('a lista para escolher traz quem já respondeu na unidade, só para quem cuida da Instrução dela', async () => {
    const r = await api.pedir('escalante', 'GET', `/api/quiz/deficiencias/militares?unidade=${api.ids.secao}`);
    expect(r.status, await r.clone().text()).toBe(200);
    expect(await r.json()).toEqual([{ id: gente.ALFA.militarId, nome: 'SD ALFA' }] satisfies MilitarDoQuiz[]);
    expect((await gente.BRAVO.pedir('GET', `/api/quiz/deficiencias/militares?unidade=${api.ids.secao}`)).status).toBe(403);
  });
});
