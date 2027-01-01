import { MSG_SO_DE_SERVICO, type EstadoDoQuiz, type SalaAberta } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Consulta } from '../src/banco/banco.ts';
import { hojeRecife } from '../src/datas.ts';
import { lerEstado } from '../src/quiz/sessao.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { apiComQuiz } from './apoio-quiz.ts';

// 6.118, Task 3: a sessão ao vivo. Dados fictícios (D7): a sala abre hoje às 14h na 1ª SB; ALFA e BRAVO na ABT (Pronto 08–20), CHARLIE no expediente (sem guarnição), os demais de serviço para
// o placar, FORA sem serviço e FERIAS afastado (manteve o serviço num afastamento: não está de serviço, 6.181).
const HOJE = hojeRecife();
const inicio = new Date(`${HOJE}T14:00:00-03:00`);
let agora = inicio;
const passar = (ms: number) => (agora = new Date(agora.getTime() + ms));
let api: ApiDeTeste;
let baralho: string;
let sala: string;
const gente: Record<string, Pessoa> = {};
const erro = async (r: Response) => [r.status, ((await r.json()) as { erro: string }).erro];
const ler = async (quem: Pessoa | 'conduz', para: string): Promise<EstadoDoQuiz> => {
  const r = quem === 'conduz' ? await api.pedir('escalante', 'GET', `/api/quiz/sessoes/${sala}/estado?para=${para}`) : await quem.pedir('GET', `/api/quiz/sessoes/${sala}/estado?para=${para}`);
  expect(r.status, await r.clone().text()).toBe(200);
  return r.json();
};
const avancar = async (extra: Record<string, unknown> = {}) => {
  const e = await ler('conduz', 'conduzir');
  const r = await api.pedir('escalante', 'POST', `/api/quiz/sessoes/${sala}/avancar`, { de: e.estado, cartaoId: e.cartao?.id ?? null, ...extra });
  expect(r.status, await r.clone().text()).toBe(204);
  return ler('conduz', 'conduzir');
};
const responder = (quem: string, cartaoId: string, alternativa: string) => gente[quem]!.pedir('POST', `/api/quiz/sessoes/${sala}/responder`, { cartaoId, alternativa });
const pontos = async (nome: string) => (await api.banco.query<{ pontos: number; sequencia: number }>('select pontos, sequencia from quiz_jogador where sessao_id = $1 and militar_id = $2', [sala, gente[nome]!.militarId])).rows[0]!;

beforeAll(async () => {
  api = await apiComQuiz(() => agora);
  const sb = api.ids.secao;
  const t = ((await (await api.pedir('escalante', 'POST', `/api/unidades/${sb}/acervo/pastas`, { nome: 'Salvamento', pastaPaiId: null })).json()) as { id: string }).id;
  baralho = ((await (await api.pedir('escalante', 'POST', '/api/quiz/baralhos', { pastaId: t, nome: 'Abordagem', unidadeId: sb })).json()) as { id: string }).id;
  for (let i = 1; i <= 4; i++) {
    expect((await api.pedir('escalante', 'POST', `/api/quiz/baralhos/${baralho}/cartoes`, { pergunta: `Pergunta ${i}`, a: 'Certa', b: 'Errada', c: null, d: null, certa: 'A', tempoSegundos: 20 })).status).toBe(201);
  }
  const pronto = await inserir(api.banco, 'servico', { unidade_id: sb, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  const turno = await inserir(api.banco, 'turno', { servico_id: pronto, letra: 'A', inicio: '08:00', fim: '20:00' });
  const escala = await inserir(api.banco, 'escala', { unidade_id: sb, nome: 'Ordinário', titulo: 'E', militares_doc: 'todos', dias_doc: 'todos' });
  await inserir(api.banco, 'escala_servico', { escala_id: escala, servico_id: pronto, ordem: 1 }, 'escala_id');
  const abt = await inserir(api.banco, 'modelo_guarnicao', { unidade_id: sb, nome: 'ABT' });
  const funcao = await inserir(api.banco, 'funcao', { unidade_id: sb, nome: 'Combatente' });
  const expediente = await inserir(api.banco, 'servico', { unidade_id: sb, nome: 'Expediente', tipo: 'ordinario', cor: '#8A94A1', sem_escala: true });
  const turnoExp = await inserir(api.banco, 'turno', { servico_id: expediente, letra: 'A', inicio: '08:00', fim: '16:00' });
  const nomes = ['ALFA', 'BRAVO', 'CHARLIE', 'DELTA', 'ECO', 'FOX', 'GOLF', 'FORA', 'FERIAS'];
  for (const [i, nome] of nomes.entries()) {
    gente[nome] = await entrarComo(api, { matricula: `10118${i}-${i}`, nome });
    const m = gente[nome]!.militarId;
    if (nome === 'FORA') continue;
    if (nome === 'CHARLIE') await inserir(api.banco, 'alocacao', { militar_id: m, escala_id: null, unidade_id: sb, servico_id: expediente, turno_id: turnoExp, data: HOJE, origem: 'manual' });
    else await inserir(api.banco, 'alocacao', { militar_id: m, escala_id: escala, servico_id: pronto, turno_id: turno, data: HOJE, modelo_id: abt, funcao_id: funcao, origem: 'manual' });
  }
  const ferias = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'Férias'")).rows[0]!.id;
  await inserir(api.banco, 'afastamento', { militar_id: gente.FERIAS!.militarId, tipo_afastamento_id: ferias, inicio: HOJE, fim: HOJE });
});
afterAll(async () => {
  await api.fechar();
});

describe('a sala', () => {
  it('abre uma por unidade; quem conduz é quem abriu', async () => {
    const r = await api.pedir('escalante', 'POST', '/api/quiz/sessoes', { baralhoId: baralho });
    expect(r.status, await r.clone().text()).toBe(201);
    sala = ((await r.json()) as { id: string }).id;
    expect(await erro(await api.pedir('escalante', 'POST', '/api/quiz/sessoes', { baralhoId: baralho }))).toEqual([409, 'Já há uma sala aberta nesta unidade.']);
    expect((await ler('conduz', 'conduzir'))).toMatchObject({ estado: 'sala_aberta', conduzo: true, total: 4, numero: null, cartao: null, baralho: 'Abordagem', unidadeSigla: '1ª SB' });
  });

  // Review Focus 3
  it('entra quem está de serviço no horário, na equipe da guarnição dele; os outros ouvem a frase', async () => {
    for (const nome of ['ALFA', 'BRAVO', 'CHARLIE', 'DELTA', 'ECO', 'FOX', 'GOLF']) expect((await gente[nome]!.pedir('POST', `/api/quiz/sessoes/${sala}/entrar`)).status, nome).toBe(204);
    expect(await erro(await gente.FORA!.pedir('POST', `/api/quiz/sessoes/${sala}/entrar`))).toEqual([403, MSG_SO_DE_SERVICO]);
    // FERIAS tem serviço no horário e um afastamento hoje: quem manteve o serviço saiu da função e não está de serviço (6.181), como quem não tem serviço
    expect(await erro(await gente.FERIAS!.pedir('POST', `/api/quiz/sessoes/${sala}/entrar`))).toEqual([403, MSG_SO_DE_SERVICO]);
    expect((await ler(gente.ALFA!, 'militar')).eu).toMatchObject({ equipe: 'ABT', pontos: 0 });
    expect((await ler(gente.CHARLIE!, 'militar')).eu).toMatchObject({ equipe: 'Sem guarnição' });
    const projetada = await ler('conduz', 'projetar');
    expect(projetada.jogadores).toBe(7);
    expect(projetada.sala).toContainEqual({ nome: 'SD ALFA', equipe: 'ABT' });
    const salas = (await (await gente.ALFA!.pedir('GET', '/api/quiz/salas-abertas')).json()) as SalaAberta[];
    expect(salas).toEqual([expect.objectContaining({ id: sala, baralho: 'Abordagem', unidadeSigla: '1ª SB', conduzo: false, entrei: true })]);
    expect(await (await gente.FORA!.pedir('GET', '/api/quiz/salas-abertas')).json()).toEqual([]);
    expect((await gente.FORA!.pedir('GET', `/api/quiz/sessoes/${sala}/estado?para=militar`)).status).toBe(403);
  });

  it('só quem conduz muda a sala', async () => {
    expect(await erro(await gente.ALFA!.pedir('POST', `/api/quiz/sessoes/${sala}/avancar`, { de: 'sala_aberta', cartaoId: null }))).toEqual([403, 'Só quem conduz muda a sala.']);
  });
});

describe('a pergunta no ar', () => {
  it('a certa não vai antes das respostas; a resposta vale uma vez e dentro do tempo (Review Focus 2)', async () => {
    const e = await avancar();
    expect(e).toMatchObject({ estado: 'pergunta_no_ar', numero: 1, divisao: null, placar: [] });
    const noCelular = await ler(gente.ALFA!, 'militar');
    expect(noCelular.cartao).toMatchObject({ pergunta: 'Pergunta 1', certa: null, tempoSegundos: 20, restanteMs: 20_000, alternativas: [{ letra: 'A', texto: 'Certa' }, { letra: 'B', texto: 'Errada' }] });
    const id = noCelular.cartao!.id;
    passar(2_000);
    expect((await responder('ALFA', id, 'A')).status).toBe(204);
    // enquanto a pergunta está no ar, o celular não revela se acertou
    expect((await ler(gente.ALFA!, 'militar')).eu).toMatchObject({ respondida: 'A', acertos: 0, perguntas: 0, ultima: null });
    expect(await erro(await responder('ALFA', id, 'B'))).toEqual([409, 'Você já respondeu.']);
    passar(8_000);
    for (const nome of ['CHARLIE', 'DELTA', 'ECO', 'FOX']) expect((await responder(nome, id, 'A')).status).toBe(204);
    expect((await responder('BRAVO', id, 'B')).status).toBe(204);
    expect((await responder('GOLF', id, 'C')).status).toBe(400);
    passar(11_100);
    expect(await erro(await responder('GOLF', id, 'A'))).toEqual([409, 'O tempo acabou.']);
    expect(await erro(await gente.FORA!.pedir('POST', `/api/quiz/sessoes/${sala}/responder`, { cartaoId: id, alternativa: 'A' }))).toEqual([403, 'Entre na sala antes de responder.']);
    expect(await pontos('ALFA')).toEqual({ pontos: 0, sequencia: 0 });

    const r = await avancar();
    expect(r).toMatchObject({ estado: 'respostas', responderam: 6, divisao: { A: 5, B: 1, C: 0, D: 0 } });
    expect(r.cartao!.certa).toBe('A');
    expect(await pontos('ALFA')).toEqual({ pontos: 950, sequencia: 1 });
    expect(await pontos('BRAVO')).toEqual({ pontos: 0, sequencia: 0 });
    // quem deixou o tempo acabar fica anotado (conta como erro nas deficiências)
    expect((await api.banco.query('select 1 from quiz_resposta where sessao_id = $1 and militar_id = $2 and alternativa is null', [sala, gente.GOLF!.militarId])).rows).toHaveLength(1);
    // a pergunta fechou: nada mais entra
    expect(await erro(await responder('GOLF', id, 'A'))).toEqual([409, 'Esta pergunta já fechou.']);
  });

  it('o placar traz só cinco, o militar vê a posição dele, e as equipes têm a média dos jogadores', async () => {
    const p = await avancar();
    expect(p.estado).toBe('placar');
    expect(p.placar).toHaveLength(5);
    expect(p.placar[0]).toMatchObject({ posicao: 1, nome: 'SD ALFA', pontos: 950, emLinha: false });
    const abt = p.equipes.find((x) => x.nome === 'ABT')!;
    // ALFA 950, DELTA/ECO/FOX 750, BRAVO e GOLF 0 (o FERIAS, que manteve o serviço num afastamento, não entrou: 6.181): média da ABT
    expect(abt).toMatchObject({ jogadores: 6, pressao: Math.round((950 + 750 * 3) / 6) });
    expect(p.equipes.find((x) => x.nome === 'Sem guarnição')).toMatchObject({ jogadores: 1, pressao: 750 });
    const meu = await ler(gente.BRAVO!, 'militar');
    expect(meu.eu).toMatchObject({ pontos: 0, posicao: expect.any(Number), acertos: 0 });
    expect(meu.placar).toEqual([]);
    expect(meu.sala).toEqual([]);
  });

  it('a pressa de quem conduz não pula pergunta: um avanço com o estado velho é recusado', async () => {
    expect(await erro(await api.pedir('escalante', 'POST', `/api/quiz/sessoes/${sala}/avancar`, { de: 'sala_aberta', cartaoId: null }))).toEqual([409, 'A sala já mudou.']);
  });

  it('três acertos seguidos somam 200; depois da última vem o pódio e encerrar', async () => {
    for (let n = 2; n <= 3; n++) {
      const e = await avancar();
      expect(e).toMatchObject({ estado: 'pergunta_no_ar', numero: n });
      expect((await responder('ALFA', e.cartao!.id, 'A')).status).toBe(204);
      await avancar();
      await avancar();
    }
    // 950 + 1000 (na hora) + 1000 + 200 do terceiro seguido
    expect(await pontos('ALFA')).toEqual({ pontos: 950 + 1000 + 1000 + 200, sequencia: 3 });
    const e = await avancar();
    expect(e).toMatchObject({ estado: 'pergunta_no_ar', numero: 4 });
    expect((await responder('ALFA', e.cartao!.id, 'B')).status).toBe(204);
    await avancar();
    expect(await pontos('ALFA')).toEqual({ pontos: 3150, sequencia: 0 });
    await avancar();
    const podio = await avancar();
    expect(podio.estado).toBe('podio');
    expect(podio.podio.map((x) => [x.posicao, x.nome])[0]).toEqual([1, 'SD ALFA']);
    expect(podio.podio).toHaveLength(3);
    // "Você acertou 3 de 4": as perguntas que fecharam com ele na sala
    expect((await ler(gente.ALFA!, 'militar')).eu).toMatchObject({ posicao: 1, acertos: 3, perguntas: 4 });
    expect((await avancar()).estado).toBe('encerrada');
    expect(await (await gente.ALFA!.pedir('GET', '/api/quiz/salas-abertas')).json()).toEqual([]);
  });
});

describe('a leitura do estado', () => {
  // Review Focus 5
  it('é uma consulta só para quem está na sala, com qualquer número de cartões', async () => {
    let n = 0;
    const contador = { query: (sql: string, p?: unknown[]) => { n++; return api.banco.query(sql, p); }, exec: (sql: string) => api.banco.exec(sql) } as Consulta;
    expect(await lerEstado(contador, sala, gente.ALFA!.usuarioId, 'militar', agora, HOJE)).toMatchObject({ estado: 'encerrada' });
    expect(n).toBe(1);
  });

  it('"Encerrar agora" no meio da pergunta fecha, mostra o pódio e depois encerra', async () => {
    const r = await api.pedir('escalante', 'POST', '/api/quiz/sessoes', { baralhoId: baralho });
    sala = ((await r.json()) as { id: string }).id;
    expect((await gente.ALFA!.pedir('POST', `/api/quiz/sessoes/${sala}/entrar`)).status).toBe(204);
    const e = await avancar();
    expect((await responder('ALFA', e.cartao!.id, 'A')).status).toBe(204);
    expect((await avancar({ encerrar: true })).estado).toBe('podio');
    expect(await pontos('ALFA')).toEqual({ pontos: 1000, sequencia: 1 });
    // encerrado na primeira de quatro: enfrentou uma
    expect((await ler(gente.ALFA!, 'militar')).eu).toMatchObject({ acertos: 1, perguntas: 1 });
    expect((await avancar({ encerrar: true })).estado).toBe('encerrada');
  });
});

describe('a sala esquecida', () => {
  const abrir = async (quem: 'escalante' | 'gestorGb', extra: Record<string, unknown> = {}) => api.pedir(quem, 'POST', '/api/quiz/sessoes', { baralhoId: baralho, ...extra });
  const estadoDe = async (id: string) => (await api.banco.query<{ estado: string }>('select estado from quiz_sessao where id = $1', [id])).rows[0]!.estado;

  it('quem cuida da Instrução encerra a sala aberta e abre outra; o que já foi respondido conta; os outros não', async () => {
    const r = await abrir('escalante');
    expect(r.status, await r.clone().text()).toBe(201);
    sala = ((await r.json()) as { id: string }).id;
    const velha = sala;
    expect((await gente.ALFA!.pedir('POST', `/api/quiz/sessoes/${velha}/entrar`)).status).toBe(204);
    const e = await avancar();
    passar(2_000);
    expect((await responder('ALFA', e.cartao!.id, 'A')).status).toBe(204);
    expect(await erro(await abrir('gestorGb'))).toEqual([409, 'Já há uma sala aberta nesta unidade.']);
    expect(await erro(await gente.ALFA!.pedir('POST', '/api/quiz/sessoes', { baralhoId: baralho, substituir: true }))).toEqual([403, 'Só quem cuida da Instrução encerra a sala aberta de outra pessoa.']);
    expect((await abrir('gestorGb', { substituir: true })).status).toBe(201);
    expect(await estadoDe(velha)).toBe('encerrada');
    expect((await api.banco.query<{ pontos: number }>('select pontos from quiz_jogador where sessao_id = $1 and militar_id = $2', [velha, gente.ALFA!.militarId])).rows[0]!.pontos).toBe(950);
  });

  it('uma sala aberta há mais de 12 horas some das salas e é encerrada quando outra abre', async () => {
    const aberta = (await api.banco.query<{ id: string }>("select id from quiz_sessao where estado <> 'encerrada'")).rows[0]!.id;
    passar(13 * 3_600_000);
    expect(await (await gente.ALFA!.pedir('GET', '/api/quiz/salas-abertas')).json()).toEqual([]);
    const r = await abrir('escalante');
    expect(r.status, await r.clone().text()).toBe(201);
    expect(await estadoDe(aberta)).toBe('encerrada');
    sala = ((await r.json()) as { id: string }).id;
    expect((await avancar({ encerrar: true })).estado).toBe('encerrada');
  });
});

describe('a pergunta que já saiu', () => {
  const MSG_NA_SALA = 'Esta pergunta está numa sala aberta. Mude depois que o quiz acabar.';
  const NOVA = { pergunta: 'Pergunta 1 corrigida', a: 'Certa', b: 'Errada', c: null, d: null, certa: 'B', tempoSegundos: 20 };

  it('no ar não se muda nem se tira; depois, mudar ou tirar guarda o que foi respondido', async () => {
    const tema = (await api.banco.query<{ id: string }>('select pasta_id as id from quiz_baralho where id = $1', [baralho])).rows[0]!.id;
    const outro = ((await (await api.pedir('escalante', 'POST', '/api/quiz/baralhos', { pastaId: tema, nome: 'Duas', unidadeId: api.ids.secao })).json()) as { id: string }).id;
    for (const n of [1, 2]) expect((await api.pedir('escalante', 'POST', `/api/quiz/baralhos/${outro}/cartoes`, { ...NOVA, pergunta: `Pergunta ${n}`, certa: 'A' })).status).toBe(201);
    const lidos = async () => (await (await api.pedir('escalante', 'GET', `/api/quiz/baralhos/${outro}`)).json()) as { baralho: { cartoes: number }; cartoes: { id: string; pergunta: string; certa: string }[] };
    const [um, dois] = (await lidos()).cartoes;
    sala = ((await (await api.pedir('escalante', 'POST', '/api/quiz/sessoes', { baralhoId: outro })).json()) as { id: string }).id;
    // o relógio andou um dia; ALFA está de serviço hoje: as respostas dele vão direto no banco
    await api.banco.query('insert into quiz_jogador (sessao_id, militar_id, equipe) values ($1, $2, $3)', [sala, gente.ALFA!.militarId, 'ABT']);
    await avancar();
    expect(await erro(await api.pedir('escalante', 'PATCH', `/api/quiz/cartoes/${um!.id}`, NOVA))).toEqual([409, MSG_NA_SALA]);
    expect(await erro(await api.pedir('escalante', 'DELETE', `/api/quiz/cartoes/${um!.id}`))).toEqual([409, MSG_NA_SALA]);
    expect((await responder('ALFA', um!.id, 'A')).status).toBe(204);
    await avancar();
    await avancar();
    await avancar();
    expect((await responder('ALFA', dois!.id, 'A')).status).toBe(204);
    await avancar({ encerrar: true });
    await avancar({ encerrar: true });

    // mudar a certa de uma que já saiu cria a versão nova; a antiga fica com as respostas
    expect((await api.pedir('escalante', 'PATCH', `/api/quiz/cartoes/${um!.id}`, NOVA)).status).toBe(200);
    const depois = await lidos();
    expect(depois.baralho.cartoes).toBe(2);
    expect(depois.cartoes.map((c) => [c.pergunta, c.certa])).toEqual([['Pergunta 1 corrigida', 'B'], ['Pergunta 2', 'A']]);
    expect(depois.cartoes[0]!.id).not.toBe(um!.id);
    const antiga = await api.banco.query<{ certa: string; acertou: boolean }>('select k.certa, r.acertou from quiz_resposta r join quiz_cartao k on k.id = r.cartao_id where r.sessao_id = $1 and k.id = $2', [sala, um!.id]);
    expect(antiga.rows).toEqual([{ certa: 'A', acertou: true }]);
    // a antiga não volta: nem se muda, nem entra na próxima sala
    expect((await api.pedir('escalante', 'PATCH', `/api/quiz/cartoes/${um!.id}`, NOVA)).status).toBe(404);
    // tirar uma que já saiu some do baralho e guarda as respostas
    expect((await api.pedir('escalante', 'DELETE', `/api/quiz/cartoes/${dois!.id}`)).status).toBe(204);
    expect((await lidos()).cartoes.map((c) => c.pergunta)).toEqual(['Pergunta 1 corrigida']);
    expect((await api.banco.query('select 1 from quiz_resposta where cartao_id = $1', [dois!.id])).rows).toHaveLength(1);
    sala = ((await (await api.pedir('escalante', 'POST', '/api/quiz/sessoes', { baralhoId: outro })).json()) as { id: string }).id;
    expect(await avancar()).toMatchObject({ numero: 1, total: 1, cartao: { pergunta: 'Pergunta 1 corrigida' } });
    await avancar({ encerrar: true });
    await avancar({ encerrar: true });
  });
});
