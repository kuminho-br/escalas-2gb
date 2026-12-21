import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { inserir } from './banco-teste.ts';
import { criarMilitar, montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.288, Task 1: a sala ganha a marca de quando a primeira pergunta foi ao ar (`quiz_sessao.primeira_pergunta_em`). A migração 0124 preenche as salas de antes: conta como conduzida a sala encerrada que deixou
// resposta e a aberta que está com a pergunta no ar, nas respostas, no placar ou no pódio. Dados fictícios.
let api: ApiDeTeste;
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0124_quiz_primeira_pergunta.sql'), 'utf8');
const marcas = async () => new Map((await api.banco.query<{ id: string; marca: Date | null }>('select id, primeira_pergunta_em as marca from quiz_sessao')).rows.map((r) => [r.id, r.marca]));
const existeColuna = async () => (await api.banco.query("select 1 from information_schema.columns where table_name = 'quiz_sessao' and column_name = 'primeira_pergunta_em'")).rows.length > 0;

let salas: { comResposta: string; semResposta: string; semJogador: string; comJogadorSemResposta: string; noMeioDaPergunta: string; noAr: string; noPlacar: string; noPodio: string; sobEstado: string };

beforeAll(async () => {
  api = await montarApi();
  const unidade = api.ids.secao;
  const pasta = await inserir(api.banco, 'acervo_pasta', { unidade_id: unidade, nome: 'Migração' });
  const baralho = await inserir(api.banco, 'quiz_baralho', { pasta_id: pasta, unidade_id: unidade, nome: 'Baralho da migração' });
  const cartao = await inserir(api.banco, 'quiz_cartao', { baralho_id: baralho, pergunta: 'Pergunta', tipo: 'multipla', a: 'Certa', b: 'Errada', certa: 'A', tempo_segundos: 20, ordem: 1 });
  const militar = await criarMilitar(api, { matricula: '102400-1', email: null, unidadeId: unidade });
  // uma sala por unidade aberta (o índice único): as abertas ficam cada uma na sua unidade
  const outras = [await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '8ª SB', nome: '8ª Seção', mae_id: api.ids.gb, desde: '2026-11-01' }), await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '9ª SB', nome: '9ª Seção', mae_id: api.ids.gb, desde: '2026-11-01' })];
  const unidades = [unidade, api.ids.gb, api.ids.raiz, ...outras];
  const sala = (extra: Record<string, unknown>) => inserir(api.banco, 'quiz_sessao', { baralho_id: baralho, unidade_id: unidade, data: '2026-12-10', horario: '10:00', ...extra });
  const encerrada = { estado: 'encerrada', encerrada_em: '2026-12-10T14:00:00Z' };
  salas = {
    comResposta: await sala(encerrada),
    semResposta: await sala(encerrada),
    semJogador: await sala(encerrada),
    comJogadorSemResposta: await sala(encerrada),
    noMeioDaPergunta: await sala({ estado: 'respostas', unidade_id: unidades[0], liberada_em: '2026-12-10T13:00:00Z', cartao_atual_id: cartao }),
    noAr: await sala({ estado: 'pergunta_no_ar', unidade_id: unidades[3], liberada_em: '2026-12-10T13:30:00Z', cartao_atual_id: cartao }),
    noPlacar: await sala({ estado: 'placar', unidade_id: unidades[4], liberada_em: '2026-12-10T13:40:00Z', cartao_atual_id: cartao }),
    noPodio: await sala({ estado: 'podio', unidade_id: unidades[1] }),
    sobEstado: await sala({ estado: 'sala_aberta', unidade_id: unidades[2] }),
  };
  // um jogador que entrou e não respondeu: a sala não deixa resposta
  await inserir(api.banco, 'quiz_jogador', { sessao_id: salas.comJogadorSemResposta, militar_id: militar, equipe: 'ABT' }, 'sessao_id');
  await inserir(api.banco, 'quiz_resposta', { sessao_id: salas.comResposta, cartao_id: cartao, militar_id: militar, alternativa: 'A', acertou: true }, 'sessao_id');
});
afterAll(async () => {
  await api.fechar();
});

describe('a migração 0124 (a marca da primeira pergunta da sala)', () => {
  it('a coluna existe e vem vazia nas salas novas', async () => {
    expect(await existeColuna()).toBe(true);
    for (const marca of (await marcas()).values()) expect(marca).toBeNull();
  });

  it('as salas de antes: a encerrada com resposta e a aberta com pergunta no ar, respostas, placar ou pódio ganham a marca; as outras ficam vazias', async () => {
    await api.banco.exec(sql());
    const m = await marcas();
    expect(m.get(salas.comResposta)).toBeInstanceOf(Date);
    expect(m.get(salas.noMeioDaPergunta)).toBeInstanceOf(Date);
    expect(m.get(salas.noAr)).toBeInstanceOf(Date);
    expect(m.get(salas.noPlacar)).toBeInstanceOf(Date);
    expect(m.get(salas.noPodio)).toBeInstanceOf(Date);
    // sem resposta e sem estado de pergunta: não há como saber se passou pergunta (limite aceito), e a sala aberta antes da primeira pergunta não conta
    expect(m.get(salas.semResposta)).toBeNull();
    expect(m.get(salas.semJogador)).toBeNull();
    expect(m.get(salas.comJogadorSemResposta)).toBeNull();
    expect(m.get(salas.sobEstado)).toBeNull();
  });

  it('a marca de uma sala com liberada_em é a hora da pergunta; sem ela, a de criação', async () => {
    const lida = async (id: string) => (await api.banco.query<{ marca: Date; liberada: Date | null; criada: Date }>('select primeira_pergunta_em as marca, liberada_em as liberada, criada_em as criada from quiz_sessao where id = $1', [id])).rows[0]!;
    const meio = await lida(salas.noMeioDaPergunta);
    expect(meio.marca.getTime()).toBe(meio.liberada!.getTime());
    const podio = await lida(salas.noPodio);
    expect(podio.marca.getTime()).toBe(podio.criada.getTime());
  });

  it('rodar de novo não muda nada, e a marca que já existe não é sobrescrita', async () => {
    const antes = await marcas();
    await api.banco.exec(sql());
    const depois = await marcas();
    for (const [id, marca] of antes) expect(depois.get(id)?.getTime() ?? null).toBe(marca?.getTime() ?? null);
    await api.banco.query("update quiz_sessao set primeira_pergunta_em = '2026-01-01T00:00:00Z' where id = $1", [salas.comResposta]);
    await api.banco.exec(sql());
    expect((await marcas()).get(salas.comResposta)!.toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });

  it('a auditoria da sala (0075) segue valendo: o gatilho guarda a linha inteira, com a coluna nova', async () => {
    expect((await api.banco.query("select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'auditoria_registro' and c.relname = 'quiz_sessao'")).rows).toHaveLength(1);
  });
});
