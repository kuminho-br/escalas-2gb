import { somarMeses, type EscalaDoMes } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { MSG_ESCALA_FORA } from '../src/escala/unidade-do-mes.ts';
import { equipePadrao, inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.98.4: a escala do mês é da escala, da unidade e do mês. Cenário fictício (D7): o 2º GB é a dona da escala do Pronto (serviço, turno A e escala); a 1ª SB é filha dele e tem 2 militares lotados no Pronto;
// o 3º GB é irmão do 2º GB (fora da árvore da dona). Usuários: o escalante e o gestor da 1ª SB e o gestor do 2º GB.
let api: ApiDeTeste;
let gb3: string;
let escala: string;
let servico: string;
let turno: string;
const militar: Record<string, string> = {};
const p = {} as Record<'gestorSecao', Pessoa>;
const atual = hojeRecife().slice(0, 7);
const mes = somarMeses(atual, 1);
const mes2 = somarMeses(atual, 2);
const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
const doMes = (unidade?: string) => `/api/escalas/${escala}/mes/${mes}${unidade ? `?unidade=${unidade}` : ''}`;

beforeAll(async () => {
  api = await montarApi();
  const maeDoGb = (await api.banco.query<{ mae_id: string }>('select mae_id from unidade where id = $1', [api.ids.gb])).rows[0]!.mae_id;
  gb3 = await inserir(api.banco, 'unidade', { tipo: 'grupamento', sigla: '3º GB T68', nome: 'Terceiro Grupamento de teste', mae_id: maeDoGb, desde: '2020-01-01' });
  const posto = await inserir(api.banco, 'posto_grad', { sigla: 'SD-E68', nome: 'Soldado E68', ordem: 943 });
  const lotar = async (nome: string, unidade: string, i: number) => {
    militar[nome] = await inserir(api.banco, 'militar', { matricula: `10069${i}-${i}`, posto_grad_id: posto, nome_guerra: nome, antiguidade: 500 + i });
    await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: unidade, equipe_id: null, jornada: 'pronto', desde: `${atual}-01` });
  };
  await lotar('SECAO1', api.ids.secao, 1);
  await lotar('SECAO2', api.ids.secao, 2);
  await lotar('DOGB', api.ids.gb, 3);
  const g = `/api/unidades/${api.ids.gb}`;
  servico = (await (await api.pedir('gestorGb', 'POST', `${g}/servicos`, { nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json()).id as string;
  turno = (await (await api.pedir('gestorGb', 'POST', `/api/servicos/${servico}/turnos`, { letra: 'A', inicio: '08:00', fim: '20:00' })).json()).turnos[0].id;
  escala = (await (await api.pedir('gestorGb', 'POST', `${g}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('gestorGb', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico] })).status).toBe(200);
  p.gestorSecao = await entrarComo(api, { matricula: '100695-5', nome: 'GESTORSECAO68', nivel: { papel: 'gestor', unidadeId: api.ids.secao } });
});
afterAll(async () => {
  await api.fechar();
});

describe('a unidade do mês nas rotas (6.98.4)', () => {
  it('sem a unidade, a escala do mês é a da dona, como antes', async () => {
    const r = await api.pedir('gestorGb', 'GET', doMes());
    expect(r.status).toBe(200);
    expect(((await r.json()) as EscalaDoMes).unidadeId).toBe(api.ids.gb);
  });

  it('a unidade abaixo da dona abre o mês dela', async () => {
    const r = await api.pedir('escalante', 'GET', doMes(api.ids.secao));
    expect(r.status).toBe(200);
    expect(((await r.json()) as EscalaDoMes).unidadeId).toBe(api.ids.secao);
  });

  it('a unidade fora da árvore da dona é recusada', async () => {
    const r = await api.pedir('admin', 'GET', doMes(gb3));
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toBe(MSG_ESCALA_FORA);
    expect((await api.pedir('admin', 'GET', doMes('nao-e-uuid'))).status).toBe(400);
  });

  it('o escalante da seção não abre o mês da dona', async () => {
    expect((await api.pedir('escalante', 'GET', doMes())).status).toBe(403);
  });

  it('a escala que não existe continua 404', async () => {
    expect((await api.pedir('admin', 'GET', `/api/escalas/00000000-0000-0000-0000-000000000000/mes/${mes}?unidade=${api.ids.secao}`)).status).toBe(404);
  });

  it('cada rota do mês aceita a unidade: nenhuma dá 403 nem 400 ao escalante da seção', async () => {
    const q = `unidade=${api.ids.secao}`;
    const rotas: [string, string][] = [
      ['GET', `${doMes(api.ids.secao)}`],
      ['GET', `/api/escalas/${escala}/mes/${mes}/pre-escala?${q}`],
      ['GET', `/api/escalas/${escala}/mes/${mes}/candidatos?${q}&data=${dia(10)}&inicio=08:00&fim=20:00`],
      ['GET', `/api/escalas/${escala}/mes/${mes}/lote?${q}&turnoId=${turno}`],
      ['GET', `/api/escalas/${escala}/mes/${mes}/registro?${q}`],
      ['GET', `/api/escalas/${escala}/ordem/${mes}?${q}`],
      ['GET', `/api/visualizacao/escalas/${escala}/mes/${mes}?${q}`],
    ];
    for (const [metodo, caminho] of rotas) {
      const r = await api.pedir('escalante', metodo, caminho);
      expect([r.status, caminho], caminho).not.toContain(403);
      expect(r.status, caminho).toBeLessThan(400);
    }
  });

  it('a gestão da seção publica e lança a prévia pela unidade dela, e o escalante da seção não publica', async () => {
    const q = `?unidade=${api.ids.secao}`;
    expect((await api.pedir('escalante', 'POST', `/api/escalas/${escala}/mes/${mes}/publicar${q}`)).status).toBe(403);
    expect((await p.gestorSecao.pedir('POST', `/api/escalas/${escala}/mes/${mes}/previa${q}`)).status).toBe(200);
  });
});

describe('a escala do mês lê e grava pela unidade do mês (6.98.4)', () => {
  const secao = () => `unidade=${api.ids.secao}`;
  const quemNoMes = async (unidade: string, d: string) => {
    const r = await api.pedir('admin', 'GET', `/api/escalas/${escala}/mes/${mes}?unidade=${unidade}`);
    const m = (await r.json()) as EscalaDoMes;
    return m.dias.find((x) => x.data === d)!.faixas.flatMap((f) => [...f.semPosto, ...f.guarnicoes.flatMap((g) => g.funcoes.flatMap((fn) => fn.ocupantes))]).map((o) => o.nomeGuerra).sort();
  };

  it('a seção vê só as alocações dela no mês da escala da dona', async () => {
    for (const [nome, unidade] of [['DOGB', api.ids.gb], ['SECAO1', api.ids.secao]] as const) {
      await inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala, unidade_id: unidade, servico_id: servico, turno_id: turno, data: dia(8), origem: 'manual' });
    }
    expect(await quemNoMes(api.ids.secao, dia(8))).toEqual(['SECAO1']);
    expect(await quemNoMes(api.ids.gb, dia(8))).toEqual(['DOGB']);
  });

  it('os candidatos da seção são os lotados nela', async () => {
    const r = await api.pedir('escalante', 'GET', `/api/escalas/${escala}/mes/${mes}/candidatos?${secao()}&data=${dia(11)}&inicio=08:00&fim=20:00`);
    expect(r.status).toBe(200);
    const nomes = ((await r.json()) as { aptos: { nomeGuerra: string }[] }).aptos.map((a) => a.nomeGuerra).sort();
    expect(nomes).toEqual(['SECAO1', 'SECAO2']);
  });

  it('escalar pela seção grava a alocação com a unidade da seção; remover, devolver e trocar mantêm a unidade da linha', async () => {
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${escala}/alocacoes?${secao()}`, { militarId: militar.SECAO1, data: dia(12), turnoId: turno, guarnicaoId: null, funcaoId: null });
    expect(r.status).toBe(201);
    const { alocacaoId } = (await r.json()) as { alocacaoId: string };
    const unidadeDe = async (tabela: string, onde: string, args: unknown[]) => (await api.banco.query<{ unidade_id: string }>(`select unidade_id from ${tabela} where ${onde}`, args)).rows.map((x) => x.unidade_id);
    expect(await unidadeDe('alocacao', 'id = $1', [alocacaoId])).toEqual([api.ids.secao]);
    // trocar por outro militar da seção: a alocação nova e a remoção ficam na seção
    expect((await api.pedir('escalante', 'POST', `/api/alocacoes/${alocacaoId}/trocar`, { militarId: militar.SECAO2, turnoId: turno })).status).toBe(200);
    expect(await unidadeDe('alocacao', 'militar_id = $1 and data = $2::date', [militar.SECAO2, dia(12)])).toEqual([api.ids.secao]);
    expect(await unidadeDe('remocao', 'militar_id = $1 and data = $2::date', [militar.SECAO1, dia(12)])).toEqual([api.ids.secao]);
    // devolver a remoção volta a alocação com a unidade da linha (a da seção)
    const remocao = (await api.banco.query<{ id: string }>('select id from remocao where militar_id = $1 and data = $2::date', [militar.SECAO1, dia(12)])).rows[0]!.id;
    await api.pedir('escalante', 'DELETE', `/api/alocacoes/${(await api.banco.query<{ id: string }>('select id from alocacao where militar_id = $1 and data = $2::date', [militar.SECAO2, dia(12)])).rows[0]!.id}`);
    expect((await api.pedir('escalante', 'POST', `/api/remocoes/${remocao}/desfazer`)).status).toBe(200);
    expect(await unidadeDe('alocacao', 'militar_id = $1 and data = $2::date', [militar.SECAO1, dia(12)])).toEqual([api.ids.secao]);
  });

  it('a pré-escala da seção usa os militares e o ciclo da seção: não escala quem é do GB', async () => {
    const alfa = await equipePadrao(api.banco, 'Alfa');
    await api.banco.query('update rastreio set equipe_id = $1 where militar_id = any($2::uuid[])', [alfa, [militar.SECAO1!, militar.SECAO2!, militar.DOGB!]]);
    const previa = await api.pedir('escalante', 'GET', `/api/escalas/${escala}/mes/${mes2}/pre-escala?${secao()}&equipe=${alfa}`);
    expect(previa.status).toBe(200);
    expect(((await previa.json()) as { entramNoTurno: number }).entramNoTurno).toBeGreaterThan(0);
    const grava = await api.pedir('escalante', 'POST', `/api/escalas/${escala}/mes/${mes2}/pre-escala?${secao()}`, { equipeDia1Id: alfa });
    expect(grava.status).toBe(201);
    const { rows } = await api.banco.query<{ nome_guerra: string; unidade_id: string }>("select distinct m.nome_guerra, a.unidade_id from alocacao a join militar m on m.id = a.militar_id where a.origem = 'pre_escala' and a.escala_id = $1 and a.data >= $2::date", [escala, `${mes2}-01`]);
    expect(rows.map((r) => r.nome_guerra).sort()).toEqual(['SECAO1', 'SECAO2']);
    expect(rows.every((r) => r.unidade_id === api.ids.secao)).toBe(true);
  });

  it('publicar na seção não publica na dona', async () => {
    expect((await p.gestorSecao.pedir('POST', `/api/escalas/${escala}/mes/${mes}/publicar?${secao()}`)).status).toBe(200);
    const daSecao = (await (await api.pedir('admin', 'GET', `/api/escalas/${escala}/mes/${mes}?${secao()}`)).json()) as EscalaDoMes;
    const daDona = (await (await api.pedir('admin', 'GET', doMes())).json()) as EscalaDoMes;
    expect(daSecao.estado.estado).toBe('publicada');
    expect(daDona.estado.estado).toBe('rascunho');
  });

  it('a cota da seção conta só as alocações da seção', async () => {
    const bioma = (await (await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/servicos`, { nome: 'Bioma', tipo: 'diaria', operacao: null, rotuloImpressao: null, cor: '#B8860B' })).json()).id as string;
    const turnoBioma = (await (await api.pedir('gestorGb', 'POST', `/api/servicos/${bioma}/turnos`, { letra: 'A', inicio: '08:00', fim: '20:00' })).json()).turnos[0].id as string;
    expect((await api.pedir('gestorGb', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico, bioma] })).status).toBe(200);
    // a cota da seção é 1; o GB já escalou um militar dele no Bioma, o que não conta para a seção
    for (const [unidade, quantidade] of [[api.ids.secao, 1], [api.ids.gb, 9]] as const) await inserir(api.banco, 'cota', { mes: `${mes}-01`, unidade_id: unidade, servico_id: bioma, quantidade, prioridade: 1 });
    await inserir(api.banco, 'alocacao', { militar_id: militar.DOGB, escala_id: escala, unidade_id: api.ids.gb, servico_id: bioma, turno_id: turnoBioma, data: dia(20), origem: 'manual' });
    const escalar = (nome: string) => api.pedir('escalante', 'POST', `/api/escalas/${escala}/alocacoes?${secao()}`, { militarId: militar[nome], data: dia(20), turnoId: turnoBioma, guarnicaoId: null, funcaoId: null });
    const primeira = await escalar('SECAO1');
    expect([primeira.status, await primeira.clone().text()]).toEqual([201, expect.any(String)]);
    const segunda = await escalar('SECAO2');
    expect(segunda.status).toBe(409);
    expect(((await segunda.json()) as { erro: string }).erro).toMatch(/acabou/);
  });

  it('a escala no passado registra a unidade da seção e pede o gestor da seção, não o da dona', async () => {
    const passado = somarMeses(atual, -1);
    // o militar já estava lotado na seção no mês passado
    await api.banco.query("update rastreio set desde = $2::date where militar_id = $1", [militar.SECAO1, `${passado}-01`]);
    await inserir(api.banco, 'escala_estado', { escala_id: escala, unidade_id: api.ids.secao, mes: `${passado}-01`, estado: 'publicada' });
    const corpo = { militarId: militar.SECAO1, data: `${passado}-15`, turnoId: turno, guarnicaoId: null, funcaoId: null, justificativa: 'Correção do lançamento do mês passado.' };
    const auxiliar = await api.pedir('escalante', 'POST', `/api/escalas/${escala}/alocacoes?${secao()}`, corpo);
    expect([auxiliar.status, await auxiliar.clone().text()]).toEqual([403, expect.any(String)]);
    const gestor = await p.gestorSecao.pedir('POST', `/api/escalas/${escala}/alocacoes?${secao()}`, corpo);
    expect([gestor.status, await gestor.clone().text()]).toEqual([201, expect.any(String)]);
    const { rows } = await api.banco.query<{ unidade_id: string }>("select unidade_id from registro_de_alteracao where escala_id = $1 and tipo = 'escala_no_passado'", [escala]);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.unidade_id === api.ids.secao)).toBe(true);
  });
});

describe('a visualização pela unidade do mês (6.98.4)', () => {
  it('a visualização mostra o mês da unidade pedida', async () => {
    // a seção publicou o mês (teste anterior) e a dona não: quem só visualiza vê o da seção e não o da dona
    const daSecao = await api.pedir('semPapel', 'GET', `/api/visualizacao/escalas/${escala}/mes/${mes}?unidade=${api.ids.secao}`);
    expect(daSecao.status).toBe(200);
    expect(((await daSecao.json()) as EscalaDoMes).unidadeId).toBe(api.ids.secao);
    expect((await api.pedir('semPapel', 'GET', `/api/visualizacao/escalas/${escala}/mes/${mes}`)).status).toBe(404);
    // a unidade fora da árvore da dona é recusada também aqui
    expect((await api.pedir('semPapel', 'GET', `/api/visualizacao/escalas/${escala}/mes/${mes}?unidade=${gb3}`)).status).toBe(400);
  });
});

describe('achados da revisão (6.98.4): a seção não mexe na linha da dona', () => {
  let guarnicao: string;
  let funcao: string;
  const secao = () => `unidade=${api.ids.secao}`;
  const daDona = (nome: string, d: string, extra: Record<string, unknown> = {}) =>
    inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala, unidade_id: api.ids.gb, servico_id: servico, turno_id: turno, data: d, origem: 'pre_escala', ...extra });

  beforeAll(async () => {
    funcao = (await (await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/funcoes`, { nome: 'Combatente E68' })).json()).id as string;
    const g = await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/guarnicoes`, { nome: 'ABT E68', vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: funcao, minimo: 0, maximo: 3, cnhExigida: null }] } });
    guarnicao = (await g.json()).id as string;
    expect((await api.pedir('gestorGb', 'PUT', `/api/escalas/${escala}/vinculos/${mes}`, { itens: [{ guarnicaoId: guarnicao, inicio: '08:00', fim: '20:00' }] })).status).toBe(200);
  });

  it('quem a dona pôs no turno sem guarnição não é movido pela seção: "já escalado", e a linha da dona fica como estava', async () => {
    const dela = await daDona('SECAO1', dia(25));
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${escala}/alocacoes?${secao()}`, { militarId: militar.SECAO1, data: dia(25), turnoId: turno, guarnicaoId: guarnicao, funcaoId: funcao });
    expect(r.status).toBe(409);
    const { rows } = await api.banco.query<{ guarnicao_id: string | null; unidade_id: string }>('select guarnicao_id, unidade_id from alocacao where id = $1', [dela]);
    expect(rows).toEqual([{ guarnicao_id: null, unidade_id: api.ids.gb }]);
    const cand = await api.pedir('escalante', 'GET', `/api/escalas/${escala}/mes/${mes}/candidatos?${secao()}&data=${dia(25)}&inicio=08:00&fim=20:00&guarnicaoId=${guarnicao}&funcaoId=${funcao}`);
    expect(((await cand.json()) as { aptos: { nomeGuerra: string }[] }).aptos.map((a) => a.nomeGuerra)).not.toContain('SECAO1');
  });

  it('quem está numa vaga da dona não aparece em "acumular" na seção', async () => {
    await daDona('SECAO2', dia(26), { guarnicao_id: guarnicao, funcao_id: funcao });
    const outra = (await (await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/funcoes`, { nome: 'Chefe E68' })).json()).id as string;
    expect((await api.pedir('gestorGb', 'PUT', `/api/guarnicoes/${guarnicao}/versoes/${mes}`, { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: funcao, minimo: 0, maximo: 3, cnhExigida: null }, { funcaoId: outra, minimo: 0, maximo: 2, cnhExigida: null }] })).status).toBe(200);
    const cand = await api.pedir('escalante', 'GET', `/api/escalas/${escala}/mes/${mes}/candidatos?${secao()}&data=${dia(26)}&inicio=08:00&fim=20:00&guarnicaoId=${guarnicao}&funcaoId=${outra}`);
    expect(cand.status).toBe(200);
    expect(((await cand.json()) as { acumular: { nomeGuerra: string }[] }).acumular.map((a) => a.nomeGuerra)).not.toContain('SECAO2');
  });

  it('a "Minha escala" não mistura na guarnição quem é de outra unidade', async () => {
    await daDona('DOGB', dia(27), { guarnicao_id: guarnicao, funcao_id: funcao });
    await inserir(api.banco, 'alocacao', { militar_id: p.gestorSecao.militarId, escala_id: escala, unidade_id: api.ids.secao, servico_id: servico, turno_id: turno, data: dia(27), guarnicao_id: guarnicao, funcao_id: funcao, origem: 'manual' });
    const minha = (await (await p.gestorSecao.pedir('GET', `/api/eu/escala/${mes}`)).json()) as { servicos: { data: string; composicao: { nomeGuerra: string }[] }[] };
    expect(minha.servicos.find((x) => x.data === dia(27))!.composicao.map((c) => c.nomeGuerra)).toEqual(['GESTORSECAO68']);
  });

  it('o "Desfazer" da resolução não devolve a remoção de outra unidade', async () => {
    const remocao = await inserir(api.banco, 'remocao', { militar_id: militar.DOGB, escala_id: escala, unidade_id: api.ids.gb, servico_id: servico, turno_id: turno, data: dia(28), devolvivel: true });
    const minha = await inserir(api.banco, 'alocacao', { militar_id: militar.SECAO2, escala_id: escala, unidade_id: api.ids.secao, servico_id: servico, turno_id: turno, data: dia(28), origem: 'manual' });
    const r = await api.pedir('escalante', 'POST', '/api/resolucoes/desfazer', { alocacaoId: minha, remocaoId: remocao });
    expect(r.status).toBe(403);
    expect((await api.banco.query('select 1 from remocao where id = $1', [remocao])).rows).toHaveLength(1);
    expect((await api.banco.query('select 1 from alocacao where id = $1', [minha])).rows).toHaveLength(1);
  });
});

describe('os casos que faltaram na seção (6.98.5)', () => {
  const secao = () => `unidade=${api.ids.secao}`;
  const escalarNaSecao = async (nome: string, d: string) => ((await (await api.pedir('escalante', 'POST', `/api/escalas/${escala}/alocacoes?${secao()}`, { militarId: militar[nome], data: d, turnoId: turno, guarnicaoId: null, funcaoId: null })).json()) as { alocacaoId: string }).alocacaoId;
  const unidadeDe = async (id: string) => (await api.banco.query<{ unidade_id: string }>('select unidade_id from alocacao where id = $1', [id])).rows[0]?.unidade_id;

  it('mudar de vaga no turno pela unidade da seção mantém a unidade da linha', async () => {
    const funcao = (await api.banco.query<{ id: string }>("select id from funcao where nome = 'Combatente E68'")).rows[0]!.id;
    const guarnicao = (await api.banco.query<{ id: string }>("select id from guarnicao where nome = 'ABT E68'")).rows[0]!.id;
    const id = await escalarNaSecao('SECAO1', dia(18));
    const r = await api.pedir('escalante', 'POST', '/api/alocacoes/movimentos', { movimentos: [{ alocacaoId: id, de: null, para: { guarnicaoId: guarnicao, funcaoId: funcao } }] });
    expect(r.status).toBe(200);
    expect(await unidadeDe(id)).toBe(api.ids.secao);
  });

  it('desfazer a escalada e o acúmulo pela seção conferem o acesso na seção', async () => {
    const id = await escalarNaSecao('SECAO2', dia(19));
    expect((await api.pedir('escalante', 'POST', `/api/alocacoes/${id}/desfazer-escalada`, { guarnicaoId: null, funcaoId: null })).status).toBe(200);
    // o acúmulo da dona não se mexe pela seção: 403
    const funcao = (await api.banco.query<{ id: string }>("select id from funcao where nome = 'Combatente E68'")).rows[0]!.id;
    const guarnicao = (await api.banco.query<{ id: string }>("select id from guarnicao where nome = 'ABT E68'")).rows[0]!.id;
    const doGb = await inserir(api.banco, 'alocacao', { militar_id: militar.DOGB, escala_id: escala, unidade_id: api.ids.gb, servico_id: servico, turno_id: turno, data: dia(19), guarnicao_id: guarnicao, funcao_id: funcao, origem: 'manual' });
    const acumulo = await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: doGb, guarnicao_id: guarnicao, funcao_id: (await api.banco.query<{ id: string }>("select id from funcao where nome = 'Chefe E68'")).rows[0]!.id });
    expect((await api.pedir('escalante', 'DELETE', `/api/acumulos/${acumulo}`)).status).toBe(403);
  });
});
