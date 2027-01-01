import type { ListaDePublicacoes, PublicacaoAberta } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { inserir } from './banco-teste.ts';
import { URL_BASE, entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.4: o "hoje" do sistema fica em dezembro de 2026, antes do relógio deste arquivo (o `relogio` abaixo, de 2027), como era quando foi escrito: com o dia de verdade depois dele, as contas criadas "hoje" passavam a valer depois do relógio do teste (403 sem nível de acesso)
fixarHoje('2026-12-15');

// 6.102.5, Tarefa 2: publicar, listar, abrir, alterar e retirar. Cenário fictício (D7): o 2º GB tem a 1ª SB (com a SUB embaixo) e a SEC-OUTRA ao lado. O relógio é injetado, em 2027.
let api: ApiDeTeste;
let relogio = new Date('2027-03-10T15:00:00Z');
const ids: Record<string, string> = {};
const gente: Record<string, Pessoa> = {};
let seq = 0;
async function pessoa(nome: string, lotada: string, nivel?: { papel: string; unidade: string }) {
  seq++;
  const p = await entrarComo(api, { matricula: `1008${String(10 + seq)}-${seq % 10}`, nome, nivel: nivel ? { papel: nivel.papel, unidadeId: ids[nivel.unidade]! } : undefined });
  await api.banco.query('delete from rastreio where militar_id = $1', [p.militarId]);
  await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: ids[lotada], jornada: 'adm', desde: '2020-01-01' });
  gente[nome] = p;
}
const nova = (extra: Record<string, unknown> = {}) => ({ unidadeId: ids.SB, titulo: 'Operação Verão 2027', resumo: 'Escalas extras na orla.', texto: 'Linha um.\r\nLinha dois.', anexoLink: null, ...extra });
const publicar = (quem: string, extra: Record<string, unknown> = {}) => gente[quem]!.pedir('POST', '/api/publicacoes', nova(extra));
const publicada = async (quem = 'CHEFE', extra: Record<string, unknown> = {}) => {
  const r = await publicar(quem, extra);
  expect(r.status, await r.clone().text()).toBe(201);
  return (await r.json()) as { id: string; endereco: string };
};
const lista = async (quem: string, limite?: number) => (await (await gente[quem]!.pedir('GET', `/api/publicacoes${limite ? `?limite=${limite}` : ''}`)).json()) as ListaDePublicacoes;
const abrir = (quem: string, endereco: string) => gente[quem]!.pedir('GET', `/api/publicacoes/${endereco}`);
const aberta = async (quem: string, endereco: string) => {
  const r = await abrir(quem, endereco);
  expect(r.status, await r.clone().text()).toBe(200);
  return (await r.json()) as Extract<PublicacaoAberta, { retirada: false }>;
};
const marcar = (quem: string, id: string) => gente[quem]!.pedir('POST', `/api/publicacoes/${id}/aberta`);
const mudar = (quem: string, id: string, corpo: object) => gente[quem]!.pedir('PATCH', `/api/publicacoes/${id}`, corpo);
const retirar = (quem: string, id: string) => gente[quem]!.pedir('POST', `/api/publicacoes/${id}/retirar`);
const erro = async (r: Response, status: number, frase: string) => {
  expect(r.status, await r.clone().text()).toBe(status);
  expect(((await r.json()) as { erro: string }).erro).toBe(frase);
};
const competencia = (incluiAbaixo: boolean) => inserir(api.banco, 'competencia', { unidade_id: ids.OUTRA, assunto: 'escalas', alcance_unidade_id: ids.SB, inclui_abaixo: incluiAbaixo, desde: '2026-01-01' });

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }));
  ids.GB = api.ids.gb;
  ids.SB = api.ids.secao;
  ids.SUB = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SUB', nome: 'Subseção', mae_id: ids.SB, desde: '2020-01-01' });
  ids.OUTRA = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SEC-OUTRA', nome: 'Seção ao lado', mae_id: ids.GB, desde: '2020-01-01' });
  await pessoa('CHEFE', 'SB', { papel: 'escalante', unidade: 'SB' });
  await pessoa('NASB', 'SB');
  await pessoa('NASUB', 'SUB');
  await pessoa('NOGB', 'GB');
  await pessoa('NAOUTRA', 'OUTRA');
  await pessoa('CHEFEGB', 'GB', { papel: 'gestor', unidade: 'GB' });
  await pessoa('ASSESSOR', 'OUTRA', { papel: 'escalante', unidade: 'OUTRA' });
}, 120000);
afterAll(async () => {
  await api.fechar();
});
beforeEach(async () => {
  relogio = new Date('2027-03-10T15:00:00Z');
  await api.banco.exec('delete from publicacao_leitura; delete from publicacao; delete from competencia where unidade_id <> (select id from unidade where mae_id is null)');
});

describe('publicar e ver (6.102.5)', () => {
  it('os lotados na unidade e abaixo veem; os de cima e os de outra não', async () => {
    const p = await publicada();
    expect(p.endereco).toBe('operacao-verao-2027');
    for (const quem of ['NASB', 'NASUB', 'CHEFE']) expect((await lista(quem)).publicacoes.map((x) => x.id), quem).toEqual([p.id]);
    // o nível de acesso de cima abre pelo endereço e altera, mas a lista dele segue a lotação, como a do aviso
    expect((await lista('CHEFEGB')).publicacoes).toEqual([]);
    expect(await aberta('CHEFEGB', p.endereco)).toMatchObject({ podeAlterar: true });
    for (const quem of ['NOGB', 'NAOUTRA']) {
      expect((await lista(quem)).publicacoes, quem).toEqual([]);
      await erro(await abrir(quem, p.endereco), 404, 'Publicação não encontrada.');
      await erro(await marcar(quem, p.id), 404, 'Publicação não encontrada.');
    }
    await erro(await abrir('NASB', 'nao-existe'), 404, 'Publicação não encontrada.');
    expect((await api.app.request(`${URL_BASE}/api/publicacoes`)).status).toBe(401);
    expect((await lista('NASB')).publicacoes[0]).toEqual({ id: p.id, endereco: p.endereco, titulo: 'Operação Verão 2027', resumo: 'Escalas extras na orla.', autor: { posto: 'SD', nomeGuerra: 'CHEFE' }, publicadaEm: '2027-03-10T15:00:00.000Z', temCapa: false, anexo: null, nova: true });
    expect(await aberta('NASB', p.endereco)).toEqual({ retirada: false, id: p.id, endereco: p.endereco, titulo: 'Operação Verão 2027', resumo: 'Escalas extras na orla.', autor: { posto: 'SD', nomeGuerra: 'CHEFE' }, publicadaEm: '2027-03-10T15:00:00.000Z', temCapa: false, nova: true, texto: 'Linha um.\nLinha dois.', unidadeId: ids.SB, unidadeSigla: '1ª SB', atualizadaEm: null, anexo: null, podeAlterar: false, abertaPor: null });
  });

  it('a competência sobre a unidade permite publicar nela; sem as de baixo, não', async () => {
    await erro(await publicar('ASSESSOR'), 403, 'Você não tem nível de acesso nesta unidade.');
    const k = await competencia(false);
    await erro(await publicar('ASSESSOR'), 403, 'Você não tem nível de acesso nesta unidade.');
    expect((await lista('ASSESSOR')).ondePublicar.map((u) => u.id)).toEqual([ids.OUTRA]);
    await api.banco.query('update competencia set inclui_abaixo = true where id = $1', [k]);
    expect((await lista('ASSESSOR')).ondePublicar.map((u) => u.id).sort()).toEqual([ids.OUTRA, ids.SB, ids.SUB].sort());
    const p = await publicada('ASSESSOR');
    expect((await aberta('NASB', p.endereco)).autor).toEqual({ posto: 'SD', nomeGuerra: 'ASSESSOR' });
    // a assessora é a autora: vê e altera a própria, mesmo sem nível na assessorada
    expect(await aberta('ASSESSOR', p.endereco)).toMatchObject({ podeAlterar: true, abertaPor: 0 });
    expect((await lista('ASSESSOR')).publicacoes.map((x) => x.id)).toEqual([p.id]);
  });

  it('quem publica onde: sem nível, 403; unidade extinta, 400; unidade que não existe, 404', async () => {
    await erro(await publicar('NASB'), 403, 'Você não tem nível de acesso nesta unidade.');
    await erro(await publicar('CHEFE', { unidadeId: ids.GB }), 403, 'Você não tem nível de acesso nesta unidade.');
    expect((await publicar('CHEFE', { unidadeId: '00000000-0000-4000-8000-000000000000' })).status).toBe(404);
    const extinta = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: `EXT${seq}`, nome: 'Seção extinta', mae_id: ids.SB, desde: '2020-01-01', ate: '2020-12-31' });
    expect((await publicar('CHEFE', { unidadeId: extinta })).status).toBe(400);
    await api.banco.query('delete from unidade where id = $1', [extinta]);
    expect((await lista('NASB')).ondePublicar).toEqual([]);
    expect((await lista('CHEFE')).ondePublicar.map((u) => u.id)).toEqual([ids.SB, ids.SUB]);
    for (const extra of [{ titulo: '' }, { titulo: 'x'.repeat(121) }, { resumo: 'x'.repeat(201) }, { texto: '  ' }, { texto: 'x'.repeat(20001) }]) expect((await publicar('CHEFE', extra)).status, JSON.stringify(extra).slice(0, 40)).toBe(400);
  });

  it('títulos iguais ganham -2', async () => {
    const [a, b] = await Promise.all([publicada(), publicada()]);
    expect([a.endereco, b.endereco].sort()).toEqual(['operacao-verao-2027', 'operacao-verao-2027-2']);
    expect((await publicada()).endereco).toBe('operacao-verao-2027-3');
  });

  it('o anexo por link só aceita http e https', async () => {
    for (const link of ['javascript:alert(1)', 'ftp://exemplo.test', 'www.exemplo.test', 'data:text/html,oi']) {
      const r = await publicar('CHEFE', { anexoLink: { nome: 'Ordem', link } });
      expect(r.status, link).toBe(400);
      expect(((await r.json()) as { campos: Record<string, string> }).campos['anexoLink.link'], link).toBeTruthy();
    }
    expect((await publicar('CHEFE', { anexoLink: { nome: '', link: 'https://exemplo.test' } })).status).toBe(400);
    const p = await publicada('CHEFE', { anexoLink: { nome: 'Ordem de serviço', link: 'https://exemplo.test/ordem' } });
    expect((await aberta('NASB', p.endereco)).anexo).toEqual({ tipo: 'link', nome: 'Ordem de serviço', link: 'https://exemplo.test/ordem' });
    expect((await lista('NASB')).publicacoes[0]!.anexo).toBe('link');
    // trocar o anexo pelo mesmo campo segue a regra
    expect((await mudar('CHEFE', p.id, { anexoLink: { nome: 'x', link: 'javascript:alert(1)' } })).status).toBe(400);
  });

  it('Nova some depois de abrir', async () => {
    const p = await publicada();
    expect((await marcar('NASB', p.id)).status).toBe(204);
    expect((await marcar('NASB', p.id)).status).toBe(204);
    expect((await api.banco.query('select 1 from publicacao_leitura where publicacao_id = $1', [p.id])).rows).toHaveLength(1);
    expect((await lista('NASB')).publicacoes[0]!.nova).toBe(false);
    expect((await lista('NASUB')).publicacoes[0]!.nova).toBe(true);
    expect(await aberta('CHEFE', p.endereco)).toMatchObject({ abertaPor: 1 });
    expect(await aberta('NASB', p.endereco)).toMatchObject({ abertaPor: null, nova: false });
  });

  it('as mais novas primeiro, com o limite', async () => {
    const velha = await publicada('CHEFE', { titulo: 'Velha' });
    relogio = new Date('2027-03-11T15:00:00Z');
    const novaP = await publicada('CHEFE', { titulo: 'Nova de hoje' });
    expect((await lista('NASB')).publicacoes.map((x) => x.id)).toEqual([novaP.id, velha.id]);
    expect((await lista('NASB', 1)).publicacoes.map((x) => x.id)).toEqual([novaP.id]);
    expect((await lista('NASB', 500)).publicacoes).toHaveLength(2);
  });
});

describe('alterar e retirar (6.102.5)', () => {
  it('quem altera é o autor ou o nível de acesso da unidade ou de cima', async () => {
    const p = await publicada();
    for (const quem of ['NASB', 'NOGB', 'ASSESSOR']) {
      await erro(await mudar(quem, p.id, { titulo: 'Outro' }), 403, 'Você não tem nível de acesso nesta unidade.');
      await erro(await retirar(quem, p.id), 403, 'Você não tem nível de acesso nesta unidade.');
    }
    await erro(await mudar('CHEFE', 'nao-e-id', { titulo: 'x' }), 404, 'Publicação não encontrada.');
    expect((await mudar('CHEFEGB', p.id, { resumo: 'Novo resumo' })).status).toBe(204);
    expect(await aberta('CHEFEGB', p.endereco)).toMatchObject({ podeAlterar: true, resumo: 'Novo resumo', atualizadaEm: '2027-03-10T15:00:00.000Z' });
    expect((await retirar('CHEFE', p.id)).status).toBe(204);
  });

  it('mudar o título não muda o endereço; sem mudança nada se grava', async () => {
    const p = await publicada('CHEFE', { anexoLink: { nome: 'Ordem', link: 'https://exemplo.test/ordem' } });
    const antes = async () => (await api.banco.query<{ n: number }>("select count(*)::int as n from auditoria where tabela = 'publicacao' and registro_id = $1 and acao = 'update'", [p.id])).rows[0]!.n;
    expect((await mudar('CHEFE', p.id, {})).status).toBe(204);
    expect((await mudar('CHEFE', p.id, { titulo: 'Operação Verão 2027', anexoLink: { nome: 'Ordem', link: 'https://exemplo.test/ordem' }, tirarCapa: true })).status).toBe(204);
    expect(await antes()).toBe(0);
    expect((await aberta('CHEFE', p.endereco)).atualizadaEm).toBeNull();
    relogio = new Date('2027-03-12T15:00:00Z');
    expect((await mudar('CHEFE', p.id, { titulo: 'Operação Inverno' })).status).toBe(204);
    expect(await aberta('CHEFE', p.endereco)).toMatchObject({ endereco: 'operacao-verao-2027', titulo: 'Operação Inverno', atualizadaEm: '2027-03-12T15:00:00.000Z' });
    // o link sai pelo null do próprio campo, ou por tirarAnexo
    expect((await mudar('CHEFE', p.id, { anexoLink: null })).status).toBe(204);
    expect((await aberta('CHEFE', p.endereco)).anexo).toBeNull();
    expect((await mudar('CHEFE', p.id, { anexoLink: { nome: 'Portal', link: 'https://exemplo.test' } })).status).toBe(204);
    expect((await mudar('CHEFE', p.id, { tirarAnexo: true })).status).toBe(204);
    expect((await aberta('CHEFE', p.endereco)).anexo).toBeNull();
    expect((await mudar('CHEFE', p.id, { unidadeId: ids.SUB })).status).toBe(400);
  });

  it('retirada não entrega conteúdo nem arquivo', async () => {
    const p = await publicada('CHEFE', { anexoLink: { nome: 'Ordem', link: 'https://exemplo.test/ordem' } });
    expect((await retirar('CHEFE', p.id)).status).toBe(204);
    for (const quem of ['NASB', 'CHEFE', 'CHEFEGB']) {
      const r = await abrir(quem, p.endereco);
      expect(r.status).toBe(200);
      expect(await r.json()).toEqual({ retirada: true });
    }
    await erro(await abrir('NAOUTRA', p.endereco), 404, 'Publicação não encontrada.');
    expect((await lista('NASB')).publicacoes).toEqual([]);
    for (const r of [await retirar('CHEFE', p.id), await mudar('CHEFE', p.id, { titulo: 'x' }), await marcar('NASB', p.id)]) await erro(r, 404, 'Publicação não encontrada.');
    expect((await api.banco.query('select retirada_por from publicacao where id = $1', [p.id])).rows).toEqual([{ retirada_por: gente.CHEFE!.usuarioId }]);
    expect((await publicada()).endereco).toBe('operacao-verao-2027-2');
  });
});
