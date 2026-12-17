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
