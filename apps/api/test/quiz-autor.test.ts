import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { apiComQuiz } from './apoio-quiz.ts';

// 6.205, Task 2 (decisão 21 do quiz): quem montou o baralho não compete nele. A monta o baralho na ala; B copia para a 1ª SB; C copia a cópia de B para o 2º GB. DUDA não montou nada.
// Cada sala abre num dia, com os quatro de serviço na unidade dela. Dados fictícios (D7).
const FRASE = 'Quem montou este baralho não compete nele. Você pode conduzir a sessão.';
const HOJE = hojeRecife();
let agora = new Date(`${HOJE}T14:00:00-03:00`);
let api: ApiDeTeste;
let ala: string;
const gente: Record<string, Pessoa> = {};
const baralho: Record<'daAla' | 'daSecao' | 'doGb', string> = { daAla: '', daSecao: '', doGb: '' };

const criar = async (quem: string, caminho: string, corpo: unknown) => {
  const r = await gente[quem]!.pedir('POST', caminho, corpo);
  expect(r.status, `${quem} ${caminho} ${await r.clone().text()}`).toBe(201);
  return ((await r.json()) as { id: string }).id;
};

/** Abre o dia seguinte, põe os quatro de serviço na unidade e abre a sala do baralho (quem conduz é `quem`). */
async function salaNoDiaSeguinte(quem: string, unidadeId: string, baralhoId: string): Promise<string> {
  agora = new Date(agora.getTime() + 86_400_000);
  const dia = hojeRecife(agora);
  const servico = await inserir(api.banco, 'servico', { unidade_id: unidadeId, nome: `Expediente ${dia}`, tipo: 'ordinario', cor: '#8A94A1', sem_escala: true });
  const turno = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '16:00' });
  for (const p of Object.values(gente)) await inserir(api.banco, 'alocacao', { militar_id: p.militarId, escala_id: null, unidade_id: unidadeId, servico_id: servico, turno_id: turno, data: dia, origem: 'manual' });
  return criar(quem, '/api/quiz/sessoes', { baralhoId });
}

const entrar = async (quem: string, sala: string) => {
  const r = await gente[quem]!.pedir('POST', `/api/quiz/sessoes/${sala}/entrar`);
  return r.status === 204 ? 'entrou' : [r.status, ((await r.json()) as { erro: string }).erro];
};
const jogadores = async (sala: string) =>
  (await api.banco.query<{ militar_id: string }>('select militar_id from quiz_jogador where sessao_id = $1', [sala])).rows.map((r) => Object.keys(gente).find((n) => gente[n]!.militarId === r.militar_id)).sort();

beforeAll(async () => {
  api = await apiComQuiz(() => agora);
  ala = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'ALA Q', nome: 'Ala do quiz', mae_id: api.ids.secao, desde: '2020-01-01' });
  for (const [i, nome] of ['ANA', 'BIA', 'CAIO', 'DUDA'].entries()) gente[nome] = await entrarComo(api, { matricula: `10120${i}-${i}`, nome });
  for (const [nome, unidadeId, papel] of [['ANA', ala, 'escalante'], ['BIA', api.ids.secao, 'escalante'], ['CAIO', api.ids.gb, 'gestor']] as const) {
    await inserir(api.banco, 'papel_usuario', { usuario_id: gente[nome]!.usuarioId, unidade_id: unidadeId, papel, desde: '2026-11-01' });
  }
  const pasta = (quem: string, unidadeId: string) => criar(quem, `/api/unidades/${unidadeId}/acervo/pastas`, { nome: 'Salvamento', pastaPaiId: null });
  baralho.daAla = await criar('ANA', '/api/quiz/baralhos', { pastaId: await pasta('ANA', ala), nome: 'Nós', unidadeId: ala });
  await criar('ANA', `/api/quiz/baralhos/${baralho.daAla}/cartoes`, { pergunta: 'Pergunta 1', a: 'Certa', b: 'Errada', c: null, d: null, certa: 'A', tempoSegundos: 20 });
  baralho.daSecao = await criar('BIA', `/api/quiz/baralhos/${baralho.daAla}/copiar`, { pastaId: await pasta('BIA', api.ids.secao), unidadeId: api.ids.secao });
  baralho.doGb = await criar('CAIO', `/api/quiz/baralhos/${baralho.daSecao}/copiar`, { pastaId: await pasta('CAIO', api.ids.gb), unidadeId: api.ids.gb });
}, 600000);
afterAll(async () => {
  await api.fechar();
});

describe('quem montou o baralho não compete nele', () => {
  // Review Focus 3
  it('o autor não entra como jogador, e conduz a sessão normalmente; quem não montou entra', async () => {
    const sala = await salaNoDiaSeguinte('ANA', ala, baralho.daAla);
    expect(await entrar('ANA', sala)).toEqual([403, FRASE]);
    expect(await entrar('BIA', sala)).toBe('entrou');
    expect(await entrar('DUDA', sala)).toBe('entrou');
    expect(await jogadores(sala)).toEqual(['BIA', 'DUDA']);
    const r = await gente.ANA!.pedir('POST', `/api/quiz/sessoes/${sala}/avancar`, { de: 'sala_aberta', cartaoId: null });
    expect(r.status, await r.clone().text()).toBe(204);
  });

  it('na cópia, nem quem copiou nem quem montou o original; quem copiou a cópia depois entra, porque não montou esta', async () => {
    const sala = await salaNoDiaSeguinte('BIA', api.ids.secao, baralho.daSecao);
    expect(await entrar('ANA', sala)).toEqual([403, FRASE]);
    expect(await entrar('BIA', sala)).toEqual([403, FRASE]);
    expect(await entrar('CAIO', sala)).toBe('entrou');
    expect(await entrar('DUDA', sala)).toBe('entrou');
    expect(await jogadores(sala)).toEqual(['CAIO', 'DUDA']);
  });

  // Review Focus 4
  it('na cadeia de cópias (A monta, B copia de A, C copia de B), A, B e C não competem no baralho de C', async () => {
    const sala = await salaNoDiaSeguinte('CAIO', api.ids.gb, baralho.doGb);
    for (const nome of ['ANA', 'BIA', 'CAIO']) expect(await entrar(nome, sala), nome).toEqual([403, FRASE]);
    expect(await entrar('DUDA', sala)).toBe('entrou');
    expect(await jogadores(sala)).toEqual(['DUDA']);
    // quem não entrou não responde
    const r = await gente.ANA!.pedir('POST', `/api/quiz/sessoes/${sala}/responder`, { cartaoId: baralho.doGb, alternativa: 'A' });
    expect(r.status).toBe(403);
  });
});

// 6.271 (item 205): quem já conduziu uma sala do baralho, ou de uma cópia dele, também não compete. A família é a árvore inteira de cópias (para cima até a raiz e para baixo por todas as cópias).
const FRASE_DO_CONDUTOR = 'Quem já conduziu uma sala deste baralho não compete nele. Você pode conduzir a sessão.';
describe('quem já conduziu uma sala do baralho não compete nele (6.271)', () => {
  const familia: Record<'original' | 'copia' | 'irma' | 'outro', string> = { original: '', copia: '', irma: '', outro: '' };

  beforeAll(async () => {
    for (const [i, nome] of ['EVA', 'FABI'].entries()) {
      gente[nome] = await entrarComo(api, { matricula: `10121${i}-${i}`, nome });
      await inserir(api.banco, 'papel_usuario', { usuario_id: gente[nome]!.usuarioId, unidade_id: api.ids.gb, papel: 'escalante', desde: '2026-11-01' });
    }
    const pasta = (quem: string, unidadeId: string) => criar(quem, `/api/unidades/${unidadeId}/acervo/pastas`, { nome: 'Conduzidos', pastaPaiId: null });
    const cartao = (quem: string, baralhoId: string) => criar(quem, `/api/quiz/baralhos/${baralhoId}/cartoes`, { pergunta: 'Pergunta 1', a: 'Certa', b: 'Errada', c: null, d: null, certa: 'A', tempoSegundos: 20 });
    familia.original = await criar('ANA', '/api/quiz/baralhos', { pastaId: await pasta('ANA', ala), nome: 'Original conduzido', unidadeId: ala });
    await cartao('ANA', familia.original);
    familia.copia = await criar('BIA', `/api/quiz/baralhos/${familia.original}/copiar`, { pastaId: await pasta('BIA', api.ids.secao), unidadeId: api.ids.secao });
    // a cópia irmã: outra cópia do mesmo original, noutra unidade
    familia.irma = await criar('CAIO', `/api/quiz/baralhos/${familia.original}/copiar`, { pastaId: await pasta('CAIO', api.ids.gb), unidadeId: api.ids.gb });
    familia.outro = await criar('ANA', '/api/quiz/baralhos', { pastaId: await pasta('ANA', ala), nome: 'Outro baralho', unidadeId: ala });
    await cartao('ANA', familia.outro);
  }, 600000);

  it('quem conduziu uma sala do baralho não entra na sala seguinte dele, nem na que conduz', async () => {
    const dela = await salaNoDiaSeguinte('EVA', api.ids.secao, familia.copia);
    expect(await entrar('EVA', dela)).toEqual([403, FRASE_DO_CONDUTOR]);
    const seguinte = await salaNoDiaSeguinte('BIA', api.ids.secao, familia.copia);
    expect(await entrar('EVA', seguinte)).toEqual([403, FRASE_DO_CONDUTOR]);
    expect(await entrar('DUDA', seguinte)).toBe('entrou');
    expect(await jogadores(seguinte)).toEqual(['DUDA']);
  });

  it('quem conduziu a sala de uma cópia não compete no original nem na cópia irmã', async () => {
    const doOriginal = await salaNoDiaSeguinte('ANA', ala, familia.original);
    expect(await entrar('EVA', doOriginal)).toEqual([403, FRASE_DO_CONDUTOR]);
    const daIrma = await salaNoDiaSeguinte('CAIO', api.ids.gb, familia.irma);
    expect(await entrar('EVA', daIrma)).toEqual([403, FRASE_DO_CONDUTOR]);
  });

  it('quem conduziu o original não compete numa cópia', async () => {
    const doOriginal = await salaNoDiaSeguinte('FABI', ala, familia.original);
    expect(await entrar('DUDA', doOriginal)).toBe('entrou');
    const daCopia = await salaNoDiaSeguinte('BIA', api.ids.secao, familia.copia);
    expect(await entrar('FABI', daCopia)).toEqual([403, FRASE_DO_CONDUTOR]);
    const daIrma = await salaNoDiaSeguinte('CAIO', api.ids.gb, familia.irma);
    expect(await entrar('FABI', daIrma)).toEqual([403, FRASE_DO_CONDUTOR]);
  });

  it('quem conduziu outro baralho, que não é da família, entra', async () => {
    const doOutro = await salaNoDiaSeguinte('ANA', ala, familia.outro);
    expect(await entrar('EVA', doOutro)).toBe('entrou');
    expect(await entrar('FABI', doOutro)).toBe('entrou');
  });

  it('quem montou e conduziu recebe a frase de quem montou', async () => {
    const dele = await salaNoDiaSeguinte('ANA', ala, familia.original);
    expect(await entrar('ANA', dele)).toEqual([403, FRASE]);
  });

  it('a cópia do meio apagada corta a família: quem conduziu o original não é mais conhecido nas cópias de baixo', async () => {
    const pastaDe = async (quem: string, unidadeId: string) => criar(quem, `/api/unidades/${unidadeId}/acervo/pastas`, { nome: 'Corte', pastaPaiId: null });
    const a = await criar('ANA', '/api/quiz/baralhos', { pastaId: await pastaDe('ANA', ala), nome: 'Cadeia A', unidadeId: ala });
    await criar('ANA', `/api/quiz/baralhos/${a}/cartoes`, { pergunta: 'P', a: 'Certa', b: 'Errada', c: null, d: null, certa: 'A', tempoSegundos: 20 });
    const b = await criar('BIA', `/api/quiz/baralhos/${a}/copiar`, { pastaId: await pastaDe('BIA', api.ids.secao), unidadeId: api.ids.secao });
    const c = await criar('CAIO', `/api/quiz/baralhos/${b}/copiar`, { pastaId: await pastaDe('CAIO', api.ids.gb), unidadeId: api.ids.gb });
    // FABI conduz uma sala do A; enquanto B está inteiro, ela não compete em C (a família é A, B e C)
    await salaNoDiaSeguinte('FABI', ala, a);
    const antes = await salaNoDiaSeguinte('CAIO', api.ids.gb, c);
    expect(await entrar('FABI', antes)).toEqual([403, FRASE_DO_CONDUTOR]);
    // B (sem sala) é apagado: C vira uma raiz nova, e FABI deixa de ser conhecida nela
    await api.banco.query('delete from quiz_baralho where id = $1', [b]);
    expect((await api.banco.query<{ origem: string | null }>('select origem_baralho_id as origem from quiz_baralho where id = $1', [c])).rows[0]!.origem).toBeNull();
    const depois = await salaNoDiaSeguinte('CAIO', api.ids.gb, c);
    expect(await entrar('FABI', depois)).toBe('entrou');
  });
});
