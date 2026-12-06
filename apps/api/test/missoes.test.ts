import type { AlcanceDaMissao, MinhasMissoes, PessoaDoAlcance } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { inserir, equipePadrao } from './banco-teste.ts';
import { URL_BASE, criarMilitar, entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.102.4, Tarefa 2: cadastrar missões, ver as minhas, marcar e desmarcar. Cenário fictício (D7): o 2º GB tem a 1ª SB (com a SUB embaixo) e a 2ª SB. O relógio é injetado, em 2027.
let api: ApiDeTeste;
let relogio = new Date('2027-03-10T15:00:00Z'); // quarta-feira
const dia = (d: string, hora = '12:00') => new Date(`${d}T${hora}:00-03:00`);
const ids: Record<string, string> = {};
const gente: Record<string, Pessoa> = {};
let seq = 0;

async function pessoa(nome: string, lotada: string, extra: { equipe?: string; nivel?: { papel: string; unidade: string } } = {}) {
  seq++;
  const p = await entrarComo(api, { matricula: `100${String(740 + seq)}-${seq % 10}`, nome, nivel: extra.nivel ? { papel: extra.nivel.papel, unidadeId: ids[extra.nivel.unidade]! } : undefined });
  await api.banco.query('delete from rastreio where militar_id = $1', [p.militarId]);
  await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: ids[lotada], jornada: extra.equipe ? 'pronto' : 'adm', equipe_id: extra.equipe ?? null, desde: '2020-01-01' });
  gente[nome] = p;
  return p;
}
const m = (nome: string) => gente[nome]!.militarId;
const cadastrar = (quem: string, destino: object, extra: Record<string, unknown> = {}) =>
  gente[quem]!.pedir('POST', '/api/missoes', { unidadeId: ids.SB, texto: 'Entregar o relatório', prazo: null, modo: 'cada_um', destino, ...extra });
const criada = async (quem: string, destino: object, extra: Record<string, unknown> = {}) => {
  const r = await cadastrar(quem, destino, extra);
  expect(r.status, await r.clone().text()).toBe(201);
  return (await r.json()) as { id: string; destinatarios: number };
};
const minhas = async (quem: string) => (await (await gente[quem]!.pedir('GET', '/api/missoes')).json()) as MinhasMissoes;
const textos = async (quem: string) => (await minhas(quem)).abertas.map((x) => x.texto);
const marcar = (quem: string, id: string, militarId?: string) => gente[quem]!.pedir('POST', `/api/missoes/${id}/cumprir`, militarId ? { militarId } : {});
const desmarcar = (quem: string, id: string, militarId?: string) => gente[quem]!.pedir('POST', `/api/missoes/${id}/desmarcar`, militarId ? { militarId } : {});
const erro = async (r: Response, status: number, frase: string) => {
  expect(r.status, await r.clone().text()).toBe(status);
  expect(((await r.json()) as { erro: string }).erro).toBe(frase);
};
const destinatariosDe = async (id: string) => (await api.banco.query<{ militar_id: string }>('select militar_id from missao_destinatario where missao_id = $1', [id])).rows.map((x) => x.militar_id).sort();
const contarMissoes = async () => (await api.banco.query<{ n: number }>('select count(*)::int as n from missao')).rows[0]!.n;

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }));
  ids.RAIZ = api.ids.raiz;
  ids.GB = api.ids.gb;
  ids.SB = api.ids.secao;
  ids.SB2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id;
  ids.SUB = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SUB', nome: 'Subseção', mae_id: ids.SB, desde: '2020-01-01' });
  ids.ALFA = await equipePadrao(api.banco, 'Alfa');
  await pessoa('CHEFE', 'SB', { nivel: { papel: 'escalante', unidade: 'SB' } });
  await pessoa('ANA', 'SB', { equipe: ids.ALFA });
  await pessoa('BETO', 'SB');
  await pessoa('CAIO', 'SUB', { equipe: ids.ALFA });
  await pessoa('DANI', 'SB2', { nivel: { papel: 'gestor', unidade: 'SB2' } });
  await pessoa('CHEFEGB', 'GB', { nivel: { papel: 'gestor', unidade: 'GB' } });
  ids.MARIA = await criarMilitar(api, { matricula: '100790-1', email: null, unidadeId: ids.SB });
  // as contas do apoio também têm lotação: o auxiliar da 1ª SB nela e o gestor do 2º GB nele (sem lotação, ficariam fora do alcance de quem não é o administrador)
  const militarDe = async (u: string) => (await api.banco.query<{ militar_id: string }>('select militar_id from usuario where id = $1', [u])).rows[0]!.militar_id;
  for (const [usuario, unidade] of [[api.usuarios.escalante, ids.SB], [api.usuarios.gestorGb, ids.GB]] as const) {
    const militar = await militarDe(usuario);
    await api.banco.query('delete from rastreio where militar_id = $1', [militar]);
    await inserir(api.banco, 'rastreio', { militar_id: militar, unidade_id: unidade, jornada: 'adm', desde: '2020-01-01' });
  }
  ids.ESCALANTE = await militarDe(api.usuarios.escalante);
}, 120000);
afterAll(async () => {
  await api.fechar();
});
beforeEach(async () => {
  relogio = new Date('2027-03-10T15:00:00Z');
  await api.banco.exec('delete from missao_destinatario; delete from missao');
});

describe('cadastrar (6.102.4)', () => {
  it('cadastrar para a unidade grava a lista fixa', async () => {
    const r = await criada('CHEFE', { tipo: 'unidade', unidadeId: ids.SB, soAUnidade: false });
    const lista = [m('CHEFE'), m('ANA'), m('BETO'), m('CAIO'), ids.MARIA, ids.ESCALANTE].sort();
    expect(r.destinatarios).toBe(lista.length);
    expect(await destinatariosDe(r.id)).toEqual(lista);
    expect(await textos('ANA')).toEqual(['Entregar o relatório']);
    // quem chega depois não recebe
    await pessoa(`NOVATO${Date.now() % 1000}`, 'SB');
    const novato = Object.keys(gente).find((n) => n.startsWith('NOVATO'))!;
    expect(await textos(novato)).toEqual([]);
    expect((await minhas('ANA')).abertas[0]).toMatchObject({ prazo: null, atrasada: false, modo: 'cada_um', autor: { posto: 'SD', nomeGuerra: 'CHEFE' }, cumpridaEm: null, cumpridaPor: null, possoDesmarcar: false });
    await api.banco.query('delete from rastreio where militar_id = $1', [m(novato)]);
  });

  it('só esta unidade deixa as de baixo de fora', async () => {
    const r = await criada('CHEFE', { tipo: 'unidade', unidadeId: ids.SB, soAUnidade: true });
    expect(await destinatariosDe(r.id)).not.toContain(m('CAIO'));
    expect(await textos('CAIO')).toEqual([]);
    expect(await textos('ANA')).toEqual(['Entregar o relatório']);
  });

  it('equipe e nível de acesso resolvem as pessoas certas', async () => {
    const equipe = await criada('CHEFE', { tipo: 'equipe', unidadeId: ids.SB, equipeId: ids.ALFA, soAUnidade: false });
    expect(await destinatariosDe(equipe.id)).toEqual([m('ANA'), m('CAIO')].sort());
    const soSb = await criada('CHEFE', { tipo: 'equipe', unidadeId: ids.SB, equipeId: ids.ALFA, soAUnidade: true });
    expect(await destinatariosDe(soSb.id)).toEqual([m('ANA')]);
    const nivel = await criada('CHEFE', { tipo: 'nivel', unidadeId: ids.SB, papel: 'escalante', soAUnidade: false });
    expect(await destinatariosDe(nivel.id)).toEqual([m('CHEFE'), ids.ESCALANTE].sort());
    expect(await destinatariosDe(nivel.id)).not.toContain(m('ANA'));
    const gestores = await criada('CHEFEGB', { tipo: 'nivel', unidadeId: ids.GB, papel: 'gestor', soAUnidade: false }, { unidadeId: ids.GB });
    expect(await destinatariosDe(gestores.id)).toEqual(expect.arrayContaining([m('CHEFEGB'), m('DANI')]));
    const soGb = await criada('CHEFEGB', { tipo: 'nivel', unidadeId: ids.GB, papel: 'gestor', soAUnidade: true }, { unidadeId: ids.GB });
    expect(await destinatariosDe(soGb.id)).not.toContain(m('DANI'));
    const pessoaSo = await criada('CHEFE', { tipo: 'pessoa', militarId: m('BETO') });
    expect(await destinatariosDe(pessoaSo.id)).toEqual([m('BETO')]);
  });

  it('pessoa fora do alcance recusa o cadastro inteiro', async () => {
    await erro(await cadastrar('CHEFE', { tipo: 'lista', militarIds: [m('ANA'), m('DANI')] }), 403, 'Você não pode mandar missão para parte dessas pessoas.');
    expect(await contarMissoes()).toBe(0);
  });

  it('no destino por nível de acesso, a recusa diz quem está fora do alcance e como mandar às outras', async () => {
    // um gestor da 1ª SB lotado na 2ª SB: recebe pelo nível, mas está fora do alcance de quem cadastra pela 1ª SB
    await pessoa('LONGE', 'SB2', { nivel: { papel: 'gestor', unidade: 'SB' } });
    try {
      await erro(
        await cadastrar('CHEFE', { tipo: 'nivel', unidadeId: ids.SB, papel: 'gestor', soAUnidade: false }),
        403,
        'Você não pode mandar missão para parte dessas pessoas. Fora do seu alcance: SD LONGE. Para mandar às outras, use "Escolher pessoas".',
      );
      expect(await contarMissoes()).toBe(0);
    } finally {
      await api.banco.query('delete from papel_usuario where usuario_id = $1', [gente.LONGE!.usuarioId]);
      await api.banco.query('delete from rastreio where militar_id = $1', [m('LONGE')]);
    }
  });

  it('sem nível de acesso na unidade em nome de quem, 403; unidade que não existe, 404; sem sessão, 401', async () => {
    await erro(await cadastrar('CHEFE', { tipo: 'pessoa', militarId: m('ANA') }, { unidadeId: ids.SB2 }), 403, 'Você não tem nível de acesso nesta unidade.');
    await erro(await cadastrar('ANA', { tipo: 'pessoa', militarId: m('BETO') }), 403, 'Você não tem nível de acesso nesta unidade.');
    expect((await cadastrar('CHEFE', { tipo: 'pessoa', militarId: m('ANA') }, { unidadeId: '00000000-0000-4000-8000-000000000000' })).status).toBe(404);
    expect((await api.app.request(`${URL_BASE}/api/missoes`)).status).toBe(401);
    expect(await contarMissoes()).toBe(0);
  });

  it('destino sem ninguém é 400 e prazo passado é 400', async () => {
    const vazia = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: `VAZIA${Date.now() % 1000}`, nome: 'Seção vazia', mae_id: ids.SB, desde: '2020-01-01' });
    await erro(await cadastrar('CHEFE', { tipo: 'unidade', unidadeId: vazia, soAUnidade: true }), 400, 'Ninguém nesse destino hoje.');
    await erro(await cadastrar('CHEFE', { tipo: 'pessoa', militarId: '00000000-0000-4000-8000-000000000000' }), 400, 'Ninguém nesse destino hoje.');
    await erro(await cadastrar('CHEFE', { tipo: 'lista', militarIds: [m('ANA'), '00000000-0000-4000-8000-000000000000'] }), 400, 'Uma das pessoas escolhidas não existe mais. Escolha de novo.');
    const r = await cadastrar('CHEFE', { tipo: 'pessoa', militarId: m('ANA') }, { prazo: '2027-03-09' });
    expect(r.status).toBe(400);
    expect(((await r.json()) as { campos: Record<string, string> }).campos).toEqual({ prazo: 'A data já passou.' });
    expect((await cadastrar('CHEFE', { tipo: 'pessoa', militarId: m('ANA') }, { prazo: '2027-03-10' })).status).toBe(201);
    expect((await cadastrar('CHEFE', { tipo: 'pessoa', militarId: m('ANA') }, { texto: 'x'.repeat(201) })).status).toBe(400);
    expect((await cadastrar('CHEFE', { tipo: 'lista', militarIds: [] })).status).toBe(400);
    expect(await contarMissoes()).toBe(1);
    await api.banco.query('delete from unidade where id = $1', [vazia]);
  });
});

describe('marcar e desmarcar (6.102.4)', () => {
  it('cada um: marcar a minha não marca a do colega', async () => {
    const { id } = await criada('CHEFE', { tipo: 'lista', militarIds: [m('ANA'), m('BETO')] });
    expect((await marcar('ANA', id)).status).toBe(204);
    const ana = await minhas('ANA');
    expect(ana.abertas).toEqual([]);
    expect(ana.cumpridas).toEqual([expect.objectContaining({ id, cumpridaPor: null, possoDesmarcar: true })]);
    expect(await textos('BETO')).toEqual(['Entregar o relatório']);
    // quem não é destinatário nem autor
    await erro(await marcar('CAIO', id), 404, 'Missão não encontrada.');
    // o autor que não está na lista precisa dizer por quem marca
    await erro(await marcar('CHEFE', id), 404, 'Missão não encontrada.');
    await erro(await marcar('ANA', '00000000-0000-4000-8000-000000000000'), 404, 'Missão não encontrada.');
    await erro(await marcar('ANA', 'nao-e-id'), 404, 'Missão não encontrada.');
  });

  it('uma vez basta: a segunda marcação é recusada', async () => {
    const { id } = await criada('CHEFE', { tipo: 'lista', militarIds: [m('ANA'), m('BETO')] }, { modo: 'uma_vez' });
    const dois = await Promise.all([marcar('ANA', id), marcar('BETO', id)]);
    expect(dois.map((r) => r.status).sort()).toEqual([204, 409]);
    await erro(await marcar('BETO', id), 409, 'Esta missão já foi cumprida.');
    const quem = dois[0]!.status === 204 ? 'ANA' : 'BETO';
    const outro = quem === 'ANA' ? 'BETO' : 'ANA';
    expect((await api.banco.query<{ cumprida_por: string }>('select cumprida_por from missao where id = $1', [id])).rows[0]!.cumprida_por).toBe(m(quem));
    const visto = (await minhas(outro)).cumpridas[0]!;
    expect(visto).toMatchObject({ id, cumpridaPor: { militarId: m(quem), posto: 'SD', nomeGuerra: quem }, possoDesmarcar: false });
    await erro(await desmarcar(outro, id), 409, 'Só quem marcou pode desmarcar.');
    expect((await desmarcar(quem, id)).status).toBe(204);
    expect(await textos(outro)).toEqual(['Entregar o relatório']);
  });

  it('o autor marca por alguém e fica registrado quem marcou', async () => {
    const { id } = await criada('CHEFE', { tipo: 'lista', militarIds: [m('ANA'), m('BETO')] });
    await erro(await marcar('BETO', id, m('ANA')), 404, 'Missão não encontrada.');
    await erro(await marcar('CHEFE', id, m('CAIO')), 404, 'Missão não encontrada.');
    expect((await marcar('CHEFE', id, m('ANA'))).status).toBe(204);
    expect((await api.banco.query('select marcada_por from missao_destinatario where missao_id = $1 and militar_id = $2', [id, m('ANA')])).rows).toEqual([{ marcada_por: gente.CHEFE!.usuarioId }]);
    expect((await minhas('ANA')).cumpridas[0]).toMatchObject({ possoDesmarcar: false });
    await erro(await desmarcar('ANA', id), 409, 'Só quem marcou pode desmarcar.');
    // marcar de novo não muda quem marcou
    expect((await marcar('ANA', id)).status).toBe(204);
    expect((await api.banco.query('select marcada_por from missao_destinatario where missao_id = $1 and militar_id = $2', [id, m('ANA')])).rows).toEqual([{ marcada_por: gente.CHEFE!.usuarioId }]);
    expect((await desmarcar('CHEFE', id, m('ANA'))).status).toBe(204);
    expect(await textos('ANA')).toEqual(['Entregar o relatório']);
    // desmarcar o que não está marcado não é erro
    expect((await desmarcar('ANA', id)).status).toBe(204);
  });

  it('só quem marcou desmarca, e só até o prazo', async () => {
    const { id } = await criada('CHEFE', { tipo: 'pessoa', militarId: m('ANA') }, { prazo: '2027-03-12' });
    await marcar('ANA', id);
    relogio = dia('2027-03-12', '23:30');
    expect((await minhas('ANA')).cumpridas[0]!.possoDesmarcar).toBe(true);
    expect((await desmarcar('ANA', id)).status).toBe(204);
    await marcar('ANA', id);
    relogio = dia('2027-03-13', '00:30');
    expect((await minhas('ANA')).cumpridas[0]!.possoDesmarcar).toBe(false);
    await erro(await desmarcar('ANA', id), 409, 'O prazo já passou: não dá mais para desmarcar.');
    // sem prazo, sempre
    const semPrazo = await criada('CHEFE', { tipo: 'pessoa', militarId: m('ANA') });
    await marcar('ANA', semPrazo.id);
    relogio = dia('2027-06-01');
    expect((await desmarcar('ANA', semPrazo.id)).status).toBe(204);
  });

  it('a atrasada continua aberta com atrasada: true', async () => {
    const { id } = await criada('CHEFE', { tipo: 'pessoa', militarId: m('ANA') }, { prazo: '2027-03-11' });
    expect((await minhas('ANA')).abertas[0]).toMatchObject({ atrasada: false });
    relogio = dia('2027-03-12');
    expect((await minhas('ANA')).abertas[0]).toMatchObject({ id, atrasada: true, prazo: '2027-03-11' });
    // a atrasada pode ser marcada
    expect((await marcar('ANA', id)).status).toBe(204);
    expect((await minhas('ANA')).cumpridas[0]).toMatchObject({ atrasada: false });
  });

  it('as abertas: as com prazo primeiro, da mais próxima à mais distante; depois as sem prazo, da mais nova à mais velha', async () => {
    await criada('CHEFE', { tipo: 'pessoa', militarId: m('ANA') }, { texto: 'sem prazo velha' });
    relogio = dia('2027-03-10', '13:00');
    await criada('CHEFE', { tipo: 'pessoa', militarId: m('ANA') }, { texto: 'depois', prazo: '2027-03-30' });
    await criada('CHEFE', { tipo: 'pessoa', militarId: m('ANA') }, { texto: 'sem prazo nova' });
    await criada('CHEFE', { tipo: 'pessoa', militarId: m('ANA') }, { texto: 'antes', prazo: '2027-03-15' });
    expect(await textos('ANA')).toEqual(['antes', 'depois', 'sem prazo nova', 'sem prazo velha']);
  });

  it('cumpridas só as desta semana', async () => {
    const sai = await criada('CHEFE', { tipo: 'pessoa', militarId: m('ANA') }, { texto: 'do domingo anterior' });
    const fica = await criada('CHEFE', { tipo: 'pessoa', militarId: m('ANA') }, { texto: 'da segunda' });
    const unica = await criada('CHEFE', { tipo: 'lista', militarIds: [m('ANA'), m('BETO')] }, { texto: 'do colega no domingo', modo: 'uma_vez' });
    relogio = dia('2027-03-07', '23:30'); // domingo da semana passada
    await marcar('ANA', sai.id);
    relogio = dia('2027-03-08', '00:30'); // segunda desta semana
    await marcar('ANA', fica.id);
    relogio = dia('2027-03-14', '23:30'); // domingo desta semana
    await marcar('BETO', unica.id);
    expect((await minhas('ANA')).cumpridas.map((x) => x.texto)).toEqual(['do colega no domingo', 'da segunda']);
    expect(await textos('ANA')).toEqual([]);
    relogio = dia('2027-03-15');
    expect((await minhas('ANA')).cumpridas).toEqual([]);
  });

  it('militar sem conta entra na lista e vê a missão depois', async () => {
    const { id, destinatarios } = await criada('CHEFE', { tipo: 'lista', militarIds: [ids.MARIA!] });
    expect(destinatarios).toBe(1);
    // a conta chega depois
    const email = 'maria790@exemplo.test';
    const { criarAdmin } = await import('../src/usuarios/criar-admin.ts');
    const matricula = (await api.banco.query<{ matricula: string }>('select matricula from militar where id = $1', [ids.MARIA])).rows[0]!.matricula;
    const { usuarioId } = await criarAdmin(api.banco, { matricula, postoSigla: 'SD', nomeGuerra: 'MARIA', email, senha: 'Segredo-de-teste-1!', hoje: '2027-03-10' });
    await api.banco.query('delete from papel_usuario where usuario_id = $1', [usuarioId]);
    const r = await api.app.request(`${URL_BASE}/api/auth/sign-in/email`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: URL_BASE }, body: JSON.stringify({ email, password: 'Segredo-de-teste-1!' }) });
    const cookie = r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const vistas = (await (await api.app.request(`${URL_BASE}/api/missoes`, { headers: { Cookie: cookie, Origin: URL_BASE } })).json()) as MinhasMissoes;
    expect(vistas.abertas.map((x) => x.id)).toEqual([id]);
  });

  it('diz quem pode cadastrar e quem já cadastrou', async () => {
    expect(await minhas('ANA')).toMatchObject({ podeCadastrar: false, cadastrei: false });
    expect(await minhas('CHEFE')).toMatchObject({ podeCadastrar: true, cadastrei: false });
    await criada('CHEFE', { tipo: 'pessoa', militarId: m('ANA') });
    expect(await minhas('CHEFE')).toMatchObject({ cadastrei: true });
  });
});

describe('as missões e os cadastros a que apontam (6.102.4)', () => {
  it('excluir a equipe usada só numa missão desativa, em vez de quebrar', async () => {
    const equipe = await inserir(api.banco, 'equipe', { unidade_id: ids.SB, nome: 'TURMA DA MISSAO', tipo: 'adm' });
    await inserir(api.banco, 'missao', { unidade_id: ids.SB, autor_id: gente.CHEFE!.usuarioId, texto: 'Para a turma', modo: 'cada_um', destino: 'equipe', destino_unidade_id: ids.SB, destino_equipe_id: equipe });
    const r = await api.pedir('admin', 'DELETE', `/api/equipes/${equipe}`);
    expect(r.status, await r.clone().text()).toBe(200);
    expect(await r.json()).toMatchObject({ desativada: true });
    expect((await api.banco.query('select ativa from equipe where id = $1', [equipe])).rows).toEqual([{ ativa: false }]);
  });

  it('a unidade com missão tem histórico, dito em palavras', async () => {
    const unidade = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'COMMISSAO', nome: 'Seção com missão', mae_id: ids.SB, desde: '2020-01-01' });
    await inserir(api.banco, 'missao', { unidade_id: unidade, autor_id: gente.CHEFE!.usuarioId, texto: 'Da seção', modo: 'cada_um', destino: 'lista' });
    const r = await api.pedir('admin', 'DELETE', `/api/unidades/${unidade}`);
    expect(r.status).toBe(409);
    expect(((await r.json()) as { erro: string }).erro).toBe('Esta unidade tem histórico (1 missão). Extinga em vez de excluir.');
    await api.banco.query('delete from missao');
    await api.banco.query('delete from unidade where id = $1', [unidade]);
  });
});

describe('o alcance de quem cadastra, para a janela (6.102.4)', () => {
  const alcance = async (quem: string) => (await (await gente[quem]!.pedir('GET', '/api/missoes/alcance')).json()) as AlcanceDaMissao;
  const buscar = async (quem: string, texto: string) => (await (await gente[quem]!.pedir('GET', `/api/missoes/alcance/militares?busca=${encodeURIComponent(texto)}`)).json()) as PessoaDoAlcance[];

  it('as unidades do nível e as de baixo, com o rótulo; a competência soma sem virar "em nome de"', async () => {
    const a = await alcance('CHEFE');
    expect(a.unidades.map((u) => u.id)).toEqual([ids.SB, ids.SUB]);
    expect(a.unidades[0]).toMatchObject({ comNivel: true, alcancaAsDeBaixo: true });
    expect(a.equipes.map((e) => e.nome)).toEqual(['Alfa', 'Bravo', 'Charlie', 'Delta']);
    const k = await inserir(api.banco, 'competencia', { unidade_id: ids.SB, assunto: 'peculio', alcance_unidade_id: ids.GB, inclui_abaixo: false, desde: '2026-01-01' });
    try {
      const com = (await alcance('CHEFE')).unidades;
      expect(com.find((u) => u.id === ids.GB)).toMatchObject({ comNivel: false, alcancaAsDeBaixo: false });
      expect(com.map((u) => u.id)).not.toContain(ids.SB2);
    } finally {
      await api.banco.query('delete from competencia where id = $1', [k]);
    }
    expect(await alcance('ANA')).toEqual({ unidades: [], equipes: [] });
  });

  it('a busca acha pelo nome ou pela matrícula, só dentro do alcance, a partir de 3 letras', async () => {
    expect(await buscar('CHEFE', 'AN')).toEqual([]);
    expect(await buscar('CHEFE', ' an ')).toEqual([]);
    const ana = await buscar('CHEFE', 'ana');
    expect(ana).toEqual([{ militarId: m('ANA'), posto: 'SD', nomeGuerra: 'ANA', lotacao: '1ª SB / 2º GB' }]);
    const matricula = (await api.banco.query<{ matricula: string }>('select matricula from militar where id = $1', [m('CAIO')])).rows[0]!.matricula;
    expect((await buscar('CHEFE', matricula.replace('-', ''))).map((x) => x.militarId)).toEqual([m('CAIO')]);
    expect(await buscar('CHEFE', 'DANI')).toEqual([]);
    expect(await buscar('ANA', 'BETO')).toEqual([]);
    // os curingas do banco não valem como curinga
    expect(await buscar('CHEFE', '%%%')).toEqual([]);
    expect((await buscar('CHEFE', '100')).length).toBeLessThanOrEqual(20);
  });
});
